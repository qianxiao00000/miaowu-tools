import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  alpha,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Grid,
  Slider,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import { PDFDocument } from 'pdf-lib';
import { saveOutputFile, showFileInFolder } from '@utils/desktopBridge';
import { stripExtension } from '@utils/documentEngine';
import { useIncomingFile } from '../../../../../contexts/IncomingFileContext';

type FilterPreset = 'bw' | 'color' | 'gray' | 'original';
type PreviewMode = 'split' | 'result' | 'original';

interface ScanOptions {
  preset: FilterPreset;
  brightness: number; // -50 ~ 50
  contrast: number; // -50 ~ 80
  shadowThreshold: number; // 0 ~ 100
}

const PRESET_LIST: {
  id: FilterPreset;
  label: string;
  desc: string;
  icon: string;
}[] = [
  {
    id: 'bw',
    label: '高清黑白扫描',
    desc: '去阴影漂白，文字锐利',
    icon: 'mdi:file-document-outline'
  },
  {
    id: 'color',
    label: '彩色增强扫描',
    desc: '去灰底，保留红章与彩字',
    icon: 'mdi:palette-outline'
  },
  {
    id: 'gray',
    label: '柔和灰阶文档',
    desc: '均匀光照，保留图表层次',
    icon: 'mdi:contrast-circle'
  },
  {
    id: 'original',
    label: '原图对比',
    desc: '不做滤镜增强',
    icon: 'mdi:image-outline'
  }
];

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * 估计局部光照背景图（通过降采样 + 局部最大值滤波去除文字影响，再双线性放大）
 */
function estimateLocalBackground(
  srcCanvas: HTMLCanvasElement,
  width: number,
  height: number
): Uint8ClampedArray {
  const maxSmallSide = 84;
  const scale = Math.min(1, maxSmallSide / Math.max(width, height));
  const sw = Math.max(12, Math.round(width * scale));
  const sh = Math.max(12, Math.round(height * scale));

  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = sw;
  smallCanvas.height = sh;
  const sctx = smallCanvas.getContext('2d', { willReadFrequently: true })!;
  sctx.imageSmoothingEnabled = true;
  sctx.drawImage(srcCanvas, 0, 0, sw, sh);

  const imgData = sctx.getImageData(0, 0, sw, sh);
  const src = imgData.data;

  // 第一步：5x5 局部亮部（近似 85 分位 / 形态学闭运算）去除深色文字对纸底估计的拉低
  const dilated = new Uint8ClampedArray(src.length);
  const radius = 2;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      let maxR = 0;
      let maxG = 0;
      let maxB = 0;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let cnt = 0;

      for (let dy = -radius; dy <= radius; dy++) {
        const ny = Math.min(sh - 1, Math.max(0, y + dy));
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = Math.min(sw - 1, Math.max(0, x + dx));
          const idx = (ny * sw + nx) * 4;
          const r = src[idx];
          const g = src[idx + 1];
          const b = src[idx + 2];
          if (r > maxR) maxR = r;
          if (g > maxG) maxG = g;
          if (b > maxB) maxB = b;
          sumR += r;
          sumG += g;
          sumB += b;
          cnt++;
        }
      }
      const outIdx = (y * sw + x) * 4;
      // 75% 局部最大 + 25% 均值，既排除文字又平滑过渡
      dilated[outIdx] = Math.round(maxR * 0.75 + (sumR / cnt) * 0.25);
      dilated[outIdx + 1] = Math.round(maxG * 0.75 + (sumG / cnt) * 0.25);
      dilated[outIdx + 2] = Math.round(maxB * 0.75 + (sumB / cnt) * 0.25);
      dilated[outIdx + 3] = 255;
    }
  }

  // 第二步：盒式平滑滤波消除块状感
  const smoothed = new Uint8ClampedArray(src.length);
  const blurR = 2;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let cnt = 0;
      for (let dy = -blurR; dy <= blurR; dy++) {
        const ny = Math.min(sh - 1, Math.max(0, y + dy));
        for (let dx = -blurR; dx <= blurR; dx++) {
          const nx = Math.min(sw - 1, Math.max(0, x + dx));
          const idx = (ny * sw + nx) * 4;
          sr += dilated[idx];
          sg += dilated[idx + 1];
          sb += dilated[idx + 2];
          cnt++;
        }
      }
      const outIdx = (y * sw + x) * 4;
      smoothed[outIdx] = Math.round(sr / cnt);
      smoothed[outIdx + 1] = Math.round(sg / cnt);
      smoothed[outIdx + 2] = Math.round(sb / cnt);
      smoothed[outIdx + 3] = 255;
    }
  }

  sctx.putImageData(new ImageData(smoothed, sw, sh), 0, 0);

  // 放大回目标尺寸获得每像素局部纸底颜色
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = width;
  bgCanvas.height = height;
  const bctx = bgCanvas.getContext('2d', { willReadFrequently: true })!;
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = 'high';
  bctx.drawImage(smallCanvas, 0, 0, width, height);
  return bctx.getImageData(0, 0, width, height).data;
}

/**
 * 对源图执行文档扫描增强并写入目标 Canvas
 */
function renderScannedCanvas(
  img: HTMLImageElement,
  targetCanvas: HTMLCanvasElement,
  options: ScanOptions,
  maxSide?: number
): void {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const scale = maxSide ? Math.min(1, maxSide / Math.max(natW, natH)) : 1;
  const w = Math.max(1, Math.round(natW * scale));
  const h = Math.max(1, Math.round(natH * scale));

  targetCanvas.width = w;
  targetCanvas.height = h;
  const ctx = targetCanvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);

  if (options.preset === 'original') {
    return;
  }

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const bgData = estimateLocalBackground(targetCanvas, w, h);

  const contrastFactor = Math.pow((options.contrast + 100) / 100, 1.35);
  const brightOffset = options.brightness * 1.4;
  // 去阴影阈值决定纸底白点截止位置（越高越强力漂白）
  const bleachStrength = options.shadowThreshold / 100; // 0 ~ 1
  const whitePoint = 252 - bleachStrength * 64; // 252 -> 188
  const blackPoint = 28 + bleachStrength * 36; // 28 -> 64

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const bgR = Math.max(48, bgData[i]);
    const bgG = Math.max(48, bgData[i + 1]);
    const bgB = Math.max(48, bgData[i + 2]);
    const bgL = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;

    if (options.preset === 'bw') {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // 局部光照归一化去除阴影
      const norm = Math.min(255, (lum / Math.max(48, bgL)) * 255);
      // 软阈值拉伸：纸底纯白，文字保持清晰深黑且不生硬锯齿
      let v: number;
      if (norm >= whitePoint) {
        v = 255;
      } else if (norm <= blackPoint) {
        v = Math.max(0, (norm / blackPoint) * 24);
      } else {
        const t = (norm - blackPoint) / Math.max(1, whitePoint - blackPoint);
        // S 型增强曲线让灰字更清晰
        const curved = t * t * (3 - 2 * t);
        v = 24 + curved * 231;
      }
      v = (v - 128) * contrastFactor + 128 + brightOffset;
      const out = clampByte(v);
      data[i] = out;
      data[i + 1] = out;
      data[i + 2] = out;
    } else if (options.preset === 'color') {
      // 按通道白平衡去灰底与阴影，保留红章与彩色文字
      const nr = Math.min(255, (r / bgR) * 255);
      const ng = Math.min(255, (g / bgG) * 255);
      const nb = Math.min(255, (b / bgB) * 255);

      const maxC = Math.max(nr, ng, nb);
      const minC = Math.min(nr, ng, nb);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;

      let outR = nr;
      let outG = ng;
      let outB = nb;

      // 低饱和度高亮度区域视为纸底，平滑漂白
      if (sat < 0.18 && lum > whitePoint - 18) {
        const bleachFactor = Math.min(
          1,
          ((lum - (whitePoint - 18)) / Math.max(12, 255 - (whitePoint - 18))) *
            (1 - sat / 0.18)
        );
        outR = nr + (255 - nr) * bleachFactor;
        outG = ng + (255 - ng) * bleachFactor;
        outB = nb + (255 - nb) * bleachFactor;
      } else if (sat >= 0.18) {
        // 对红章、蓝笔等彩色区域略微增强饱和度
        const avg = (nr + ng + nb) / 3;
        const boost = 1.18;
        outR = avg + (nr - avg) * boost;
        outG = avg + (ng - avg) * boost;
        outB = avg + (nb - avg) * boost;
      }

      outR = (outR - 128) * contrastFactor + 128 + brightOffset;
      outG = (outG - 128) * contrastFactor + 128 + brightOffset;
      outB = (outB - 128) * contrastFactor + 128 + brightOffset;

      data[i] = clampByte(outR);
      data[i + 1] = clampByte(outG);
      data[i + 2] = clampByte(outB);
    } else {
      // gray：柔和灰阶文档
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const norm = Math.min(255, (lum / Math.max(48, bgL)) * 255);
      // 混合光照矫正与原灰度，保留图表/阴影自然层次
      let v =
        lum * (1 - 0.72 * bleachStrength) + norm * (0.72 * bleachStrength);
      if (v > whitePoint + 8) {
        const k = (v - (whitePoint + 8)) / Math.max(1, 255 - (whitePoint + 8));
        v = v + (255 - v) * k * 0.8;
      }
      v = (v - 128) * contrastFactor + 128 + brightOffset;
      const out = clampByte(v);
      data[i] = out;
      data[i + 1] = out;
      data[i + 2] = out;
    }
  }

  ctx.putImageData(imageData, 0, 0);
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('导出图片失败，请重试。'));
      },
      type,
      quality
    );
  });
}

export default function DocScanner() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const inputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const { consumeIncomingFiles } = useIncomingFile();

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string>('');
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);

  const [preset, setPreset] = useState<FilterPreset>('bw');
  const [brightness, setBrightness] = useState<number>(0);
  const [contrast, setContrast] = useState<number>(20);
  const [shadowThreshold, setShadowThreshold] = useState<number>(55);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('split');

  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null);
  const [savedPath, setSavedPath] = useState<string>('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('请选择有效的图片文件（JPG / PNG / WebP 等）。');
      return;
    }
    setError(null);
    setStatusMsg(null);
    setSavedPath('');
    setSourceFile(file);

    const url = URL.createObjectURL(file);
    setSourceUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });

    const img = new Image();
    img.onload = () => {
      setLoadedImage(img);
      setImgSize({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => {
      setError('图片加载失败，请检查文件是否损坏。');
    };
    img.src = url;
  }, []);

  // 自动接管拖入或剪贴板传入的图片
  useEffect(() => {
    const incoming = consumeIncomingFiles();
    const firstImage = incoming.find((f) => f.type.startsWith('image/'));
    if (firstImage) {
      loadFile(firstImage);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 支持 Ctrl+V 直接粘贴截图
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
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

  // 清理 ObjectURL
  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  // 实时渲染预览 Canvas（防抖 40ms 保证滑块丝滑）
  useEffect(() => {
    if (!loadedImage || !previewCanvasRef.current) return;
    const timer = window.setTimeout(() => {
      if (!previewCanvasRef.current) return;
      renderScannedCanvas(
        loadedImage,
        previewCanvasRef.current,
        { preset, brightness, contrast, shadowThreshold },
        1280
      );
    }, 40);
    return () => window.clearTimeout(timer);
  }, [loadedImage, preset, brightness, contrast, shadowThreshold, previewMode]);

  const handleResetParams = () => {
    setBrightness(0);
    setContrast(20);
    setShadowThreshold(55);
  };

  const buildFullResCanvas = (): HTMLCanvasElement => {
    if (!loadedImage) {
      throw new Error('请先上传文档图片。');
    }
    const canvas = document.createElement('canvas');
    renderScannedCanvas(loadedImage, canvas, {
      preset,
      brightness,
      contrast,
      shadowThreshold
    });
    return canvas;
  };

  const handleExportPng = async () => {
    if (!sourceFile || !loadedImage) return;
    setExporting('png');
    setError(null);
    setStatusMsg(null);
    setSavedPath('');
    try {
      const canvas = buildFullResCanvas();
      const blob = await canvasToBlob(canvas, 'image/png');
      const baseName = stripExtension(sourceFile.name);
      const outFile = new File([blob], `${baseName}_扫描件.png`, {
        type: 'image/png'
      });
      const res = await saveOutputFile(outFile);
      if (res.saved) {
        if (res.filePath) setSavedPath(res.filePath);
        setStatusMsg(
          `已导出高清扫描件 PNG（${canvas.width} × ${canvas.height} px，${(
            outFile.size / 1024
          ).toFixed(1)} KB）。`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存 PNG 失败。');
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    if (!sourceFile || !loadedImage) return;
    setExporting('pdf');
    setError(null);
    setStatusMsg(null);
    setSavedPath('');
    try {
      const canvas = buildFullResCanvas();
      const isLandscape = canvas.width > canvas.height * 1.15;
      // 标准 A4 点尺寸：595.28 x 841.89 pt
      const pageW = isLandscape ? 841.89 : 595.28;
      const pageH = isLandscape ? 595.28 : 841.89;
      const margin = 16;

      const pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([pageW, pageH]);

      // 黑白扫描件用 PNG 保持极致锐利，超大彩色图用高质 JPEG 防止 PDF 体积膨胀
      const useJpeg =
        preset !== 'bw' && canvas.width * canvas.height > 2_500_000;
      const blob = await canvasToBlob(
        canvas,
        useJpeg ? 'image/jpeg' : 'image/png',
        useJpeg ? 0.92 : undefined
      );
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const embedded = useJpeg
        ? await pdfDoc.embedJpg(bytes)
        : await pdfDoc.embedPng(bytes);

      const availW = pageW - margin * 2;
      const availH = pageH - margin * 2;
      const fitScale = Math.min(availW / canvas.width, availH / canvas.height);
      const drawW = canvas.width * fitScale;
      const drawH = canvas.height * fitScale;
      const x = (pageW - drawW) / 2;
      const y = (pageH - drawH) / 2;

      page.drawImage(embedded, { x, y, width: drawW, height: drawH });
      const pdfBytes = await pdfDoc.save();
      const copy = new Uint8Array(pdfBytes);

      const baseName = stripExtension(sourceFile.name);
      const outFile = new File([copy.buffer], `${baseName}_扫描件_A4.pdf`, {
        type: 'application/pdf'
      });
      const res = await saveOutputFile(outFile);
      if (res.saved) {
        if (res.filePath) setSavedPath(res.filePath);
        setStatusMsg(
          `已导出标准 A4 ${isLandscape ? '横向' : '纵向'}扫描 PDF（${(
            outFile.size / 1024
          ).toFixed(1)} KB）。`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '导出 A4 PDF 失败。');
    } finally {
      setExporting(null);
    }
  };

  return (
    <Stack spacing={2.5} id="tool">
      {/* 1. 上传区 */}
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            mb={1.5}
          >
            <Typography fontSize={15.5} fontWeight={700}>
              1. 导入手机拍摄的文档照片
            </Typography>
            {sourceFile && (
              <Stack direction="row" spacing={1} alignItems="center">
                {imgSize && (
                  <Chip
                    size="small"
                    label={`${imgSize.w} × ${imgSize.h} px`}
                    variant="outlined"
                  />
                )}
                <Button
                  size="small"
                  color="secondary"
                  onClick={() => inputRef.current?.click()}
                >
                  更换图片
                </Button>
              </Stack>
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
                icon="mdi:scanner"
                fontSize={44}
                color={theme.palette.primary.main}
              />
              <Typography fontWeight={700} fontSize={15.5} mt={1}>
                点击选择文档照片，拖放到此处，或直接 Ctrl+V 粘贴
              </Typography>
              <Typography fontSize={13} color="text.secondary" mt={0.5}>
                自动去除光照不均与暗角阴影，将发灰纸底漂白为清晰可打印扫描件 ·
                100% 本地离线处理
              </Typography>
            </Box>
          ) : (
            <Stack
              direction="row"
              spacing={1.2}
              alignItems="center"
              flexWrap="wrap"
              useFlexGap
            >
              <Chip
                icon={<Icon icon="mdi:image-check-outline" fontSize={18} />}
                label={`${sourceFile.name} (${(sourceFile.size / 1024).toFixed(
                  1
                )} KB)`}
                color="primary"
                variant="outlined"
                sx={{ fontWeight: 600 }}
              />
              <Typography fontSize={12.5} color="text.secondary">
                提示：可直接按 Ctrl+V 粘贴新的截图覆盖当前图片
              </Typography>
            </Stack>
          )}
        </CardContent>
      </Card>

      {loadedImage && (
        <>
          {/* 2. 扫描滤镜与参数微调 */}
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                mb={1.5}
              >
                <Typography fontSize={15.5} fontWeight={700}>
                  2. 扫描滤镜与精细调节
                </Typography>
                <Button size="small" onClick={handleResetParams}>
                  恢复默认参数
                </Button>
              </Stack>

              <Grid container spacing={1.5} mb={2.5}>
                {PRESET_LIST.map((item) => {
                  const active = preset === item.id;
                  return (
                    <Grid item xs={12} sm={6} md={3} key={item.id}>
                      <Box
                        onClick={() => setPreset(item.id)}
                        sx={{
                          p: 1.6,
                          borderRadius: '12px',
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
                          transition: 'all 0.15s ease',
                          '&:hover': {
                            borderColor: theme.palette.primary.main
                          }
                        }}
                      >
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Icon
                            icon={item.icon}
                            fontSize={20}
                            color={
                              active
                                ? theme.palette.primary.main
                                : theme.palette.text.secondary
                            }
                          />
                          <Typography fontWeight={700} fontSize={14}>
                            {item.label}
                          </Typography>
                        </Stack>
                        <Typography
                          fontSize={12}
                          color="text.secondary"
                          mt={0.5}
                        >
                          {item.desc}
                        </Typography>
                      </Box>
                    </Grid>
                  );
                })}
              </Grid>

              <Grid container spacing={3}>
                <Grid item xs={12} md={4}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography fontSize={13.5} fontWeight={600}>
                      去阴影与漂白强度
                    </Typography>
                    <Typography fontSize={13} color="primary" fontWeight={700}>
                      {shadowThreshold}%
                    </Typography>
                  </Stack>
                  <Slider
                    value={shadowThreshold}
                    min={0}
                    max={100}
                    disabled={preset === 'original'}
                    onChange={(_, v) => setShadowThreshold(v as number)}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography fontSize={13.5} fontWeight={600}>
                      文字对比度增强
                    </Typography>
                    <Typography fontSize={13} color="primary" fontWeight={700}>
                      {contrast > 0 ? `+${contrast}` : contrast}
                    </Typography>
                  </Stack>
                  <Slider
                    value={contrast}
                    min={-50}
                    max={80}
                    disabled={preset === 'original'}
                    onChange={(_, v) => setContrast(v as number)}
                  />
                </Grid>
                <Grid item xs={12} md={4}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography fontSize={13.5} fontWeight={600}>
                      整体亮度微调
                    </Typography>
                    <Typography fontSize={13} color="primary" fontWeight={700}>
                      {brightness > 0 ? `+${brightness}` : brightness}
                    </Typography>
                  </Stack>
                  <Slider
                    value={brightness}
                    min={-50}
                    max={50}
                    disabled={preset === 'original'}
                    onChange={(_, v) => setBrightness(v as number)}
                  />
                </Grid>
              </Grid>
            </CardContent>
          </Card>

          {/* 3. 处理前后实时对比预览 & 导出 */}
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                justifyContent="space-between"
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                spacing={1.5}
                mb={2}
              >
                <Typography fontSize={15.5} fontWeight={700}>
                  3. 实时效果预览与导出
                </Typography>

                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={previewMode}
                  onChange={(_, v: PreviewMode | null) => {
                    if (v) setPreviewMode(v);
                  }}
                >
                  <ToggleButton value="split">左右对比</ToggleButton>
                  <ToggleButton value="result">仅看扫描件</ToggleButton>
                  <ToggleButton value="original">仅看原图</ToggleButton>
                </ToggleButtonGroup>
              </Stack>

              <Grid container spacing={2} mb={2.5}>
                {(previewMode === 'split' || previewMode === 'original') && (
                  <Grid item xs={12} md={previewMode === 'split' ? 6 : 12}>
                    <Box
                      sx={{
                        p: 1.5,
                        borderRadius: '12px',
                        border: isDark
                          ? '1px solid rgba(255,255,255,0.12)'
                          : '1px solid rgba(58,53,46,0.12)',
                        backgroundColor: isDark
                          ? 'rgba(0,0,0,0.25)'
                          : '#F6F4EC',
                        textAlign: 'center'
                      }}
                    >
                      <Typography
                        fontSize={12.5}
                        fontWeight={700}
                        color="text.secondary"
                        mb={1}
                      >
                        原图
                      </Typography>
                      <Box
                        component="img"
                        src={sourceUrl}
                        alt="原图预览"
                        sx={{
                          maxWidth: '100%',
                          maxHeight: 520,
                          objectFit: 'contain',
                          borderRadius: '8px',
                          display: 'block',
                          mx: 'auto'
                        }}
                      />
                    </Box>
                  </Grid>
                )}

                <Grid
                  item
                  xs={12}
                  md={previewMode === 'split' ? 6 : 12}
                  sx={{
                    display: previewMode === 'original' ? 'none' : 'block'
                  }}
                >
                  <Box
                    sx={{
                      p: 1.5,
                      borderRadius: '12px',
                      border: `1.5px solid ${alpha(
                        theme.palette.primary.main,
                        0.45
                      )}`,
                      backgroundColor: isDark ? 'rgba(0,0,0,0.25)' : '#F4FAEE',
                      textAlign: 'center'
                    }}
                  >
                    <Typography
                      fontSize={12.5}
                      fontWeight={700}
                      color="primary"
                      mb={1}
                    >
                      扫描增强效果（
                      {PRESET_LIST.find((p) => p.id === preset)?.label}）
                    </Typography>
                    <Box
                      component="canvas"
                      ref={previewCanvasRef}
                      sx={{
                        maxWidth: '100%',
                        maxHeight: 520,
                        objectFit: 'contain',
                        borderRadius: '8px',
                        display: 'block',
                        mx: 'auto',
                        boxShadow: '0 2px 12px rgba(0,0,0,0.08)'
                      }}
                    />
                  </Box>
                </Grid>
              </Grid>

              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1.5}
                alignItems={{ xs: 'stretch', sm: 'center' }}
              >
                <Button
                  variant="contained"
                  size="large"
                  disabled={Boolean(exporting)}
                  onClick={handleExportPng}
                  startIcon={
                    exporting === 'png' ? (
                      <CircularProgress size={18} color="inherit" />
                    ) : (
                      <Icon icon="mdi:file-image-outline" fontSize={20} />
                    )
                  }
                  sx={{ borderRadius: '12px', px: 3, py: 1.2 }}
                >
                  {exporting === 'png' ? '正在生成高清 PNG...' : '保存高清 PNG'}
                </Button>

                <Button
                  variant="outlined"
                  size="large"
                  disabled={Boolean(exporting)}
                  onClick={handleExportPdf}
                  startIcon={
                    exporting === 'pdf' ? (
                      <CircularProgress size={18} color="inherit" />
                    ) : (
                      <Icon icon="mdi:file-pdf-box" fontSize={20} />
                    )
                  }
                  sx={{ borderRadius: '12px', px: 3, py: 1.2 }}
                >
                  {exporting === 'pdf'
                    ? '正在生成 A4 PDF...'
                    : '直接导出 A4 PDF'}
                </Button>

                {savedPath && (
                  <Button
                    variant="text"
                    size="large"
                    onClick={() => showFileInFolder(savedPath)}
                    startIcon={
                      <Icon icon="mdi:folder-open-outline" fontSize={20} />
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
                <Alert severity="success" sx={{ mt: 2, borderRadius: '12px' }}>
                  {statusMsg}
                  {savedPath ? `（保存路径：${savedPath}）` : ''}
                </Alert>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </Stack>
  );
}
