import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  alpha,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  CircularProgress,
  FormControlLabel,
  Grid,
  Slider,
  Stack,
  TextField,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import { saveOutputFile, showFileInFolder } from '@utils/desktopBridge';
import { stripExtension } from '@utils/documentEngine';
import { useIncomingFile } from '../../../../../contexts/IncomingFileContext';

type SizePresetId =
  | '1inch'
  | 'small1inch'
  | '2inch'
  | 'small2inch'
  | 'square'
  | 'custom';

type BgColorId = 'keep' | 'white' | 'blue' | 'red';

interface SizePreset {
  id: SizePresetId;
  label: string;
  desc: string;
  width: number;
  height: number;
}

const SIZE_PRESETS: SizePreset[] = [
  {
    id: '1inch',
    label: '标准一寸',
    desc: '295 × 413 px',
    width: 295,
    height: 413
  },
  {
    id: 'small1inch',
    label: '小一寸',
    desc: '260 × 378 px',
    width: 260,
    height: 378
  },
  {
    id: '2inch',
    label: '标准二寸',
    desc: '413 × 579 px',
    width: 413,
    height: 579
  },
  {
    id: 'small2inch',
    label: '小二寸',
    desc: '413 × 531 px',
    width: 413,
    height: 531
  },
  {
    id: 'square',
    label: '正方形头像',
    desc: '500 × 500 px',
    width: 500,
    height: 500
  },
  {
    id: 'custom',
    label: '自定义尺寸',
    desc: '手动输入宽高',
    width: 295,
    height: 413
  }
];

const BG_OPTIONS: {
  id: BgColorId;
  label: string;
  hex: string | null;
  rgb: [number, number, number] | null;
}[] = [
  { id: 'keep', label: '保持原底', hex: null, rgb: null },
  { id: 'white', label: '纯白底', hex: '#FFFFFF', rgb: [255, 255, 255] },
  { id: 'blue', label: '证件蓝', hex: '#438EDB', rgb: [67, 142, 219] },
  { id: 'red', label: '证件红', hex: '#D92B2B', rgb: [217, 43, 43] }
];

function colorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  // 近似感知加权色差（0 ~ 441）
  return Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db) * 1.732;
}

function median(arr: number[]): number {
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/**
 * 采样四角与上边缘像素，估算纯色背景主色
 */
function sampleCornerBackground(
  data: Uint8ClampedArray,
  w: number,
  h: number
): [number, number, number] {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];

  const patch = Math.max(2, Math.min(8, Math.floor(Math.min(w, h) * 0.04)));
  const corners: [number, number][] = [
    [0, 0],
    [w - patch, 0],
    [0, Math.floor(h * 0.18)],
    [w - patch, Math.floor(h * 0.18)],
    [0, h - patch],
    [w - patch, h - patch]
  ];

  for (const [cx, cy] of corners) {
    for (let dy = 0; dy < patch; dy++) {
      for (let dx = 0; dx < patch; dx++) {
        const x = Math.min(w - 1, Math.max(0, cx + dx));
        const y = Math.min(h - 1, Math.max(0, cy + dy));
        const idx = (y * w + x) * 4;
        rs.push(data[idx]);
        gs.push(data[idx + 1]);
        bs.push(data[idx + 2]);
      }
    }
  }
  return [median(rs), median(gs), median(bs)];
}

/**
 * 四角采样 + 边缘连通域洪水填充 + 边缘羽化平滑替换证件照纯色背景
 */
function replaceIdPhotoBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  targetRgb: [number, number, number],
  tolerance: number, // 10 ~ 100
  feather: number // 0 ~ 100
): void {
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const [bgR, bgG, bgB] = sampleCornerBackground(data, w, h);

  const total = w * h;
  // 0 = 未访问前景，1 = 强背景，2 = 边缘过渡羽化带
  const mask = new Uint8Array(total);
  const visited = new Uint8Array(total);

  // 阈值换算
  const strongThreshold = tolerance * 1.65;
  const softThreshold = strongThreshold + 12 + feather * 0.75;

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const tryEnqueueBorder = (x: number, y: number) => {
    const pos = y * w + x;
    if (visited[pos]) return;
    const idx = pos * 4;
    const d = colorDistance(
      data[idx],
      data[idx + 1],
      data[idx + 2],
      bgR,
      bgG,
      bgB
    );
    if (d <= softThreshold) {
      visited[pos] = 1;
      mask[pos] = d <= strongThreshold ? 1 : 2;
      queue[tail++] = pos;
    }
  };

  // 从图像四条边注入种子点
  for (let x = 0; x < w; x++) {
    tryEnqueueBorder(x, 0);
    tryEnqueueBorder(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryEnqueueBorder(0, y);
    tryEnqueueBorder(w - 1, y);
  }

  // BFS 4 邻域连通域扩散
  while (head < tail) {
    const pos = queue[head++];
    if (mask[pos] === 2) continue; // 过渡带不再继续穿透人物内部
    const x = pos % w;
    const y = (pos - x) / w;

    const neighbors: number[] = [];
    if (x > 0) neighbors.push(pos - 1);
    if (x < w - 1) neighbors.push(pos + 1);
    if (y > 0) neighbors.push(pos - w);
    if (y < h - 1) neighbors.push(pos + w);

    for (const npos of neighbors) {
      if (visited[npos]) continue;
      const idx = npos * 4;
      const d = colorDistance(
        data[idx],
        data[idx + 1],
        data[idx + 2],
        bgR,
        bgG,
        bgB
      );
      if (d <= strongThreshold) {
        visited[npos] = 1;
        mask[npos] = 1;
        queue[tail++] = npos;
      } else if (d <= softThreshold) {
        visited[npos] = 1;
        mask[npos] = 2;
      }
    }
  }

  // 再次扩展 1px 软边以平滑头发/肩膀边缘锯齿
  const [tr, tg, tb] = targetRgb;
  const edgeAlpha = new Float32Array(total);
  for (let pos = 0; pos < total; pos++) {
    if (mask[pos] === 1) {
      edgeAlpha[pos] = 1;
    } else if (mask[pos] === 2) {
      const idx = pos * 4;
      const d = colorDistance(
        data[idx],
        data[idx + 1],
        data[idx + 2],
        bgR,
        bgG,
        bgB
      );
      const t =
        1 -
        Math.min(
          1,
          Math.max(
            0,
            (d - strongThreshold) / Math.max(1, softThreshold - strongThreshold)
          )
        );
      edgeAlpha[pos] = t;
    }
  }

  // 对边缘做 3x3 局部羽化均值，避免孤立噪点
  if (feather > 0) {
    const blurStrength = (feather / 100) * 0.65;
    const smoothed = new Float32Array(edgeAlpha);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const pos = y * w + x;
        const c = edgeAlpha[pos];
        if (c > 0 && c < 1) {
          const avg =
            (edgeAlpha[pos - w - 1] +
              edgeAlpha[pos - w] +
              edgeAlpha[pos - w + 1] +
              edgeAlpha[pos - 1] +
              c * 2 +
              edgeAlpha[pos + 1] +
              edgeAlpha[pos + w - 1] +
              edgeAlpha[pos + w] +
              edgeAlpha[pos + w + 1]) /
            10;
          smoothed[pos] = c * (1 - blurStrength) + avg * blurStrength;
        }
      }
    }
    for (let pos = 0; pos < total; pos++) {
      const a = smoothed[pos];
      if (a <= 0) continue;
      const idx = pos * 4;
      if (a >= 0.99) {
        data[idx] = tr;
        data[idx + 1] = tg;
        data[idx + 2] = tb;
      } else {
        data[idx] = Math.round(data[idx] * (1 - a) + tr * a);
        data[idx + 1] = Math.round(data[idx + 1] * (1 - a) + tg * a);
        data[idx + 2] = Math.round(data[idx + 2] * (1 - a) + tb * a);
      }
    }
  } else {
    for (let pos = 0; pos < total; pos++) {
      const a = edgeAlpha[pos];
      if (a <= 0) continue;
      const idx = pos * 4;
      data[idx] = Math.round(data[idx] * (1 - a) + tr * a);
      data[idx + 1] = Math.round(data[idx + 1] * (1 - a) + tg * a);
      data[idx + 2] = Math.round(data[idx + 2] * (1 - a) + tb * a);
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

/**
 * 将源图按目标证件照尺寸 cover 居中裁剪并应用换底色
 */
function renderIdPhotoCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  width: number,
  height: number,
  verticalOffsetPct: number,
  bgColor: BgColorId,
  tolerance: number,
  feather: number
): void {
  const safeW = Math.max(50, Math.min(4000, Math.round(width)));
  const safeH = Math.max(50, Math.min(4000, Math.round(height)));
  canvas.width = safeW;
  canvas.height = safeH;

  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 先填白底防止透明 PNG 出现黑底
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, safeW, safeH);

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale = Math.max(safeW / srcW, safeH / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;

  const offsetX = (safeW - drawW) / 2;
  const baseOffsetY = (safeH - drawH) / 2;
  const maxShiftY = Math.max(0, (drawH - safeH) / 2);
  const offsetY = baseOffsetY + (verticalOffsetPct / 100) * maxShiftY;

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

  const bgOpt = BG_OPTIONS.find((b) => b.id === bgColor);
  if (bgOpt?.rgb) {
    replaceIdPhotoBackground(ctx, safeW, safeH, bgOpt.rgb, tolerance, feather);
  }
}

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('编码 JPEG 失败'));
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * 使用二分查找精准控制输出体积 <= maxKB（KB）
 */
async function compressCanvasToMaxKB(
  canvas: HTMLCanvasElement,
  limitEnabled: boolean,
  maxKB: number
): Promise<{ blob: Blob; quality: number; hitLimit: boolean }> {
  if (!limitEnabled) {
    const blob = await canvasToJpegBlob(canvas, 0.94);
    return { blob, quality: 0.94, hitLimit: true };
  }

  const maxBytes = Math.max(5, maxKB) * 1024;
  // 先尝试 0.95 高画质，如果已经满足就直接返回
  const highBlob = await canvasToJpegBlob(canvas, 0.95);
  if (highBlob.size <= maxBytes) {
    return { blob: highBlob, quality: 0.95, hitLimit: true };
  }

  // 检查最低画质是否满足
  const minBlob = await canvasToJpegBlob(canvas, 0.05);
  if (minBlob.size > maxBytes) {
    return { blob: minBlob, quality: 0.05, hitLimit: false };
  }

  let low = 0.05;
  let high = 0.95;
  let bestBlob = minBlob;
  let bestQuality = 0.05;

  for (let i = 0; i < 10; i++) {
    const mid = (low + high) / 2;
    const blob = await canvasToJpegBlob(canvas, mid);
    if (blob.size <= maxBytes) {
      bestBlob = blob;
      bestQuality = mid;
      low = mid;
    } else {
      high = mid;
    }
  }

  return { blob: bestBlob, quality: bestQuality, hitLimit: true };
}

export default function IdPhotoHelper() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const inputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const { consumeIncomingFiles } = useIncomingFile();

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);

  const [presetId, setPresetId] = useState<SizePresetId>('1inch');
  const [customWidth, setCustomWidth] = useState<number>(295);
  const [customHeight, setCustomHeight] = useState<number>(413);
  const [verticalOffset, setVerticalOffset] = useState<number>(15);

  const [bgColor, setBgColor] = useState<BgColorId>('keep');
  const [tolerance, setTolerance] = useState<number>(36);
  const [feather, setFeather] = useState<number>(45);

  const [limitSize, setLimitSize] = useState<boolean>(false);
  const [targetKB, setTargetKB] = useState<number>(100);

  const [previewInfo, setPreviewInfo] = useState<{
    width: number;
    height: number;
    bytes: number;
    quality: number;
    hitLimit: boolean;
  } | null>(null);
  const [cachedBlob, setCachedBlob] = useState<Blob | null>(null);
  const [computing, setComputing] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savedPath, setSavedPath] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activePreset = SIZE_PRESETS.find((p) => p.id === presetId)!;
  const targetWidth = presetId === 'custom' ? customWidth : activePreset.width;
  const targetHeight =
    presetId === 'custom' ? customHeight : activePreset.height;

  const loadFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('请选择有效的照片文件（JPG / PNG / WebP 等）。');
      return;
    }
    setError(null);
    setStatusMsg(null);
    setSavedPath('');
    setSourceFile(file);

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      setLoadedImage(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError('照片加载失败，请检查文件是否损坏。');
    };
    img.src = url;
  }, []);

  useEffect(() => {
    const incoming = consumeIncomingFiles();
    const firstImage = incoming.find((f) => f.type.startsWith('image/'));
    if (firstImage) loadFile(firstImage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            loadFile(f);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadFile]);

  // 实时渲染证件照并计算精准压缩后 KB 数
  useEffect(() => {
    if (!loadedImage || !previewCanvasRef.current) return;
    let cancelled = false;
    setComputing(true);

    const timer = window.setTimeout(async () => {
      if (cancelled || !previewCanvasRef.current) return;
      try {
        renderIdPhotoCanvas(
          previewCanvasRef.current,
          loadedImage,
          targetWidth,
          targetHeight,
          verticalOffset,
          bgColor,
          tolerance,
          feather
        );
        const { blob, quality, hitLimit } = await compressCanvasToMaxKB(
          previewCanvasRef.current,
          limitSize,
          targetKB
        );
        if (cancelled) return;
        setCachedBlob(blob);
        setPreviewInfo({
          width: previewCanvasRef.current.width,
          height: previewCanvasRef.current.height,
          bytes: blob.size,
          quality,
          hitLimit
        });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '证件照渲染失败。');
        }
      } finally {
        if (!cancelled) setComputing(false);
      }
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    loadedImage,
    targetWidth,
    targetHeight,
    verticalOffset,
    bgColor,
    tolerance,
    feather,
    limitSize,
    targetKB
  ]);

  const handleSave = async () => {
    if (!sourceFile || !cachedBlob || !previewInfo) return;
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    setSavedPath('');
    try {
      const baseName = stripExtension(sourceFile.name);
      const sizeTag = `${previewInfo.width}x${previewInfo.height}`;
      const outFile = new File(
        [cachedBlob],
        `${baseName}_证件照_${sizeTag}.jpg`,
        {
          type: 'image/jpeg'
        }
      );
      const res = await saveOutputFile(outFile);
      if (res.saved) {
        if (res.filePath) setSavedPath(res.filePath);
        setStatusMsg(
          `已导出证件照 JPG（${previewInfo.width} × ${
            previewInfo.height
          } px，实际大小 ${(outFile.size / 1024).toFixed(1)} KB）。`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存证件照失败。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={2.5} id="tool">
      {/* 1. 导入照片 */}
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            mb={1.5}
          >
            <Typography fontSize={15.5} fontWeight={700}>
              1. 选择人像照片
            </Typography>
            {sourceFile && (
              <Button
                size="small"
                color="secondary"
                onClick={() => inputRef.current?.click()}
              >
                更换照片
              </Button>
            )}
          </Stack>

          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) loadFile(f);
              e.target.value = '';
            }}
          />

          {!sourceFile ? (
            <Box
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) loadFile(f);
              }}
              sx={{
                p: 4,
                borderRadius: '14px',
                border: `2px dashed ${
                  isDark
                    ? 'rgba(182, 206, 174, 0.28)'
                    : 'rgba(58, 53, 46, 0.22)'
                }`,
                backgroundColor: isDark ? 'rgba(21, 26, 21, 0.5)' : '#FAF7EE',
                textAlign: 'center',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                '&:hover': {
                  borderColor: theme.palette.primary.main,
                  backgroundColor: alpha(
                    theme.palette.primary.main,
                    isDark ? 0.14 : 0.08
                  )
                }
              }}
            >
              <Icon
                icon="mdi:card-account-details-outline"
                fontSize={44}
                color={theme.palette.primary.main}
              />
              <Typography fontWeight={700} fontSize={15.5} mt={1}>
                点击选择证件照或纯色背景人像，拖入此处或 Ctrl+V 粘贴
              </Typography>
              <Typography fontSize={13} color="text.secondary" mt={0.5}>
                一键改一寸/二寸像素尺寸、替换红/蓝/白纯色底、精准控体积 ≤ 指定
                KB · 零外网下载秒完成
              </Typography>
            </Box>
          ) : (
            <Chip
              icon={<Icon icon="mdi:account-box-outline" fontSize={18} />}
              label={`${sourceFile.name}（原图 ${(
                sourceFile.size / 1024
              ).toFixed(1)} KB）`}
              color="primary"
              variant="outlined"
              sx={{ fontWeight: 600 }}
            />
          )}
        </CardContent>
      </Card>

      {loadedImage && (
        <Grid container spacing={2.5}>
          {/* 左侧：参数控制面板 */}
          <Grid item xs={12} md={7}>
            <Stack spacing={2.5}>
              {/* 尺寸规格 */}
              <Card>
                <CardContent sx={{ p: 3 }}>
                  <Typography fontSize={15.5} fontWeight={700} mb={1.5}>
                    2. 尺寸规格与裁剪位置
                  </Typography>

                  <Grid container spacing={1.2} mb={2}>
                    {SIZE_PRESETS.map((item) => {
                      const active = presetId === item.id;
                      return (
                        <Grid item xs={6} sm={4} key={item.id}>
                          <Box
                            onClick={() => setPresetId(item.id)}
                            sx={{
                              p: 1.4,
                              borderRadius: '10px',
                              cursor: 'pointer',
                              border: `1.5px solid ${
                                active
                                  ? theme.palette.primary.main
                                  : isDark
                                    ? 'rgba(255,255,255,0.12)'
                                    : 'rgba(58,53,46,0.14)'
                              }`,
                              backgroundColor: active
                                ? alpha(
                                    theme.palette.primary.main,
                                    isDark ? 0.18 : 0.1
                                  )
                                : 'transparent',
                              '&:hover': {
                                borderColor: theme.palette.primary.main
                              }
                            }}
                          >
                            <Typography fontWeight={700} fontSize={13.5}>
                              {item.label}
                            </Typography>
                            <Typography fontSize={11.5} color="text.secondary">
                              {item.desc}
                            </Typography>
                          </Box>
                        </Grid>
                      );
                    })}
                  </Grid>

                  {presetId === 'custom' && (
                    <Stack direction="row" spacing={1.5} mb={2}>
                      <TextField
                        size="small"
                        type="number"
                        label="宽度 (px)"
                        value={customWidth}
                        onChange={(e) =>
                          setCustomWidth(
                            Math.max(
                              50,
                              Math.min(4000, Number(e.target.value) || 295)
                            )
                          )
                        }
                        inputProps={{ min: 50, max: 4000 }}
                      />
                      <TextField
                        size="small"
                        type="number"
                        label="高度 (px)"
                        value={customHeight}
                        onChange={(e) =>
                          setCustomHeight(
                            Math.max(
                              50,
                              Math.min(4000, Number(e.target.value) || 413)
                            )
                          )
                        }
                        inputProps={{ min: 50, max: 4000 }}
                      />
                    </Stack>
                  )}

                  <Stack direction="row" justifyContent="space-between">
                    <Typography fontSize={13} fontWeight={600}>
                      人像上下裁剪微调（防切头顶）
                    </Typography>
                    <Typography
                      fontSize={12.5}
                      color="primary"
                      fontWeight={700}
                    >
                      {verticalOffset > 0
                        ? `+${verticalOffset}%`
                        : `${verticalOffset}%`}
                    </Typography>
                  </Stack>
                  <Slider
                    size="small"
                    value={verticalOffset}
                    min={-100}
                    max={100}
                    onChange={(_, v) => setVerticalOffset(v as number)}
                  />
                </CardContent>
              </Card>

              {/* 换底色 */}
              <Card>
                <CardContent sx={{ p: 3 }}>
                  <Typography fontSize={15.5} fontWeight={700} mb={1.5}>
                    3. 一键换纯色背景
                  </Typography>

                  <Stack
                    direction="row"
                    spacing={1.2}
                    flexWrap="wrap"
                    useFlexGap
                    mb={2}
                  >
                    {BG_OPTIONS.map((opt) => {
                      const active = bgColor === opt.id;
                      return (
                        <Box
                          key={opt.id}
                          onClick={() => setBgColor(opt.id)}
                          sx={{
                            px: 1.8,
                            py: 1,
                            borderRadius: '10px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                            border: `1.5px solid ${
                              active
                                ? theme.palette.primary.main
                                : isDark
                                  ? 'rgba(255,255,255,0.14)'
                                  : 'rgba(58,53,46,0.16)'
                            }`,
                            backgroundColor: active
                              ? alpha(
                                  theme.palette.primary.main,
                                  isDark ? 0.18 : 0.1
                                )
                              : 'transparent'
                          }}
                        >
                          {opt.hex ? (
                            <Box
                              sx={{
                                width: 18,
                                height: 18,
                                borderRadius: '50%',
                                backgroundColor: opt.hex,
                                border: '1px solid rgba(0,0,0,0.2)'
                              }}
                            />
                          ) : (
                            <Icon icon="mdi:image-filter-none" fontSize={18} />
                          )}
                          <Typography fontSize={13.5} fontWeight={700}>
                            {opt.label}
                          </Typography>
                        </Box>
                      );
                    })}
                  </Stack>

                  {bgColor !== 'keep' && (
                    <Grid container spacing={2.5}>
                      <Grid item xs={12} sm={6}>
                        <Stack direction="row" justifyContent="space-between">
                          <Typography fontSize={12.5} fontWeight={600}>
                            背景色差容差
                          </Typography>
                          <Typography
                            fontSize={12.5}
                            color="primary"
                            fontWeight={700}
                          >
                            {tolerance}
                          </Typography>
                        </Stack>
                        <Slider
                          size="small"
                          value={tolerance}
                          min={10}
                          max={100}
                          onChange={(_, v) => setTolerance(v as number)}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <Stack direction="row" justifyContent="space-between">
                          <Typography fontSize={12.5} fontWeight={600}>
                            发丝/边缘柔和度
                          </Typography>
                          <Typography
                            fontSize={12.5}
                            color="primary"
                            fontWeight={700}
                          >
                            {feather}%
                          </Typography>
                        </Stack>
                        <Slider
                          size="small"
                          value={feather}
                          min={0}
                          max={100}
                          onChange={(_, v) => setFeather(v as number)}
                        />
                      </Grid>
                    </Grid>
                  )}
                </CardContent>
              </Card>

              {/* 精准控体积 */}
              <Card>
                <CardContent sx={{ p: 3 }}>
                  <Typography fontSize={15.5} fontWeight={700} mb={1}>
                    4. 精准限制文件体积（报名系统常用）
                  </Typography>

                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={limitSize}
                        onChange={(e) => setLimitSize(e.target.checked)}
                      />
                    }
                    label={
                      <Typography fontWeight={600} fontSize={14}>
                        限制输出文件大小 ≤ 指定 KB（二分查找最优画质）
                      </Typography>
                    }
                  />

                  {limitSize && (
                    <Stack spacing={1.5} mt={1.5}>
                      <Stack
                        direction="row"
                        spacing={1}
                        alignItems="center"
                        flexWrap="wrap"
                        useFlexGap
                      >
                        {[20, 50, 100, 200, 300].map((kb) => (
                          <Chip
                            key={kb}
                            label={`≤ ${kb} KB`}
                            color={targetKB === kb ? 'primary' : 'default'}
                            variant={targetKB === kb ? 'filled' : 'outlined'}
                            onClick={() => setTargetKB(kb)}
                            sx={{ fontWeight: 600 }}
                          />
                        ))}
                        <TextField
                          size="small"
                          type="number"
                          label="上限 (KB)"
                          value={targetKB}
                          onChange={(e) =>
                            setTargetKB(
                              Math.max(5, Number(e.target.value) || 50)
                            )
                          }
                          sx={{ width: 120 }}
                          inputProps={{ min: 5, max: 5000 }}
                        />
                      </Stack>
                    </Stack>
                  )}
                </CardContent>
              </Card>
            </Stack>
          </Grid>

          {/* 右侧：实时效果预览与导出 */}
          <Grid item xs={12} md={5}>
            <Card sx={{ position: { md: 'sticky' }, top: 16 }}>
              <CardContent sx={{ p: 3 }}>
                <Typography fontSize={15.5} fontWeight={700} mb={1.5}>
                  实时成片预览
                </Typography>

                <Box
                  sx={{
                    p: 2.5,
                    borderRadius: '12px',
                    border: isDark
                      ? '1px solid rgba(255,255,255,0.12)'
                      : '1px solid rgba(58,53,46,0.14)',
                    backgroundColor: isDark ? '#111511' : '#F4F1E8',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    mb: 2
                  }}
                >
                  <Box
                    component="canvas"
                    ref={previewCanvasRef}
                    sx={{
                      maxWidth: '100%',
                      maxHeight: 380,
                      width: 'auto',
                      height: 'auto',
                      borderRadius: '6px',
                      boxShadow: '0 6px 20px rgba(0,0,0,0.14)'
                    }}
                  />
                </Box>

                {previewInfo && (
                  <Stack spacing={1} mb={2}>
                    <Stack
                      direction="row"
                      spacing={1}
                      flexWrap="wrap"
                      useFlexGap
                      justifyContent="center"
                    >
                      <Chip
                        size="small"
                        icon={<Icon icon="mdi:resize" />}
                        label={`${previewInfo.width} × ${previewInfo.height} px`}
                        variant="outlined"
                      />
                      <Chip
                        size="small"
                        icon={<Icon icon="mdi:file-outline" />}
                        color={
                          limitSize
                            ? previewInfo.hitLimit
                              ? 'success'
                              : 'warning'
                            : 'primary'
                        }
                        label={`实际体积：${(previewInfo.bytes / 1024).toFixed(
                          1
                        )} KB`}
                        sx={{ fontWeight: 700 }}
                      />
                      <Chip
                        size="small"
                        label={`JPEG 画质 ${Math.round(
                          previewInfo.quality * 100
                        )}%`}
                        variant="outlined"
                      />
                    </Stack>

                    {limitSize && !previewInfo.hitLimit && (
                      <Alert
                        severity="warning"
                        sx={{ borderRadius: '10px', py: 0.5 }}
                      >
                        当前尺寸下最低 JPEG 画质仍略高于 {targetKB}{' '}
                        KB，建议适当调大上限或减小像素尺寸。
                      </Alert>
                    )}
                  </Stack>
                )}

                <Stack spacing={1.2}>
                  <Button
                    variant="contained"
                    size="large"
                    fullWidth
                    disabled={saving || computing || !cachedBlob}
                    onClick={handleSave}
                    startIcon={
                      saving || computing ? (
                        <CircularProgress size={18} color="inherit" />
                      ) : (
                        <Icon icon="mdi:download" fontSize={20} />
                      )
                    }
                    sx={{ borderRadius: '12px', py: 1.25 }}
                  >
                    {computing
                      ? '正在计算最优压缩...'
                      : saving
                        ? '正在保存...'
                        : '保存证件照 JPG'}
                  </Button>

                  {savedPath && (
                    <Button
                      variant="outlined"
                      size="medium"
                      fullWidth
                      onClick={() => showFileInFolder(savedPath)}
                      startIcon={
                        <Icon icon="mdi:folder-open-outline" fontSize={18} />
                      }
                      sx={{ borderRadius: '12px' }}
                    >
                      打开所在文件夹
                    </Button>
                  )}
                </Stack>

                {error && (
                  <Alert severity="error" sx={{ mt: 2, borderRadius: '12px' }}>
                    {error}
                  </Alert>
                )}
                {statusMsg && !error && (
                  <Alert
                    severity="success"
                    sx={{ mt: 2, borderRadius: '12px' }}
                  >
                    {statusMsg}
                  </Alert>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}
    </Stack>
  );
}
