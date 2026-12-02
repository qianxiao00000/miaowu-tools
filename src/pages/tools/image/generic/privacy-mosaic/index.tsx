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
  FormControlLabel,
  Grid,
  Slider,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import { saveOutputFile, showFileInFolder } from '@utils/desktopBridge';
import { stripExtension } from '@utils/documentEngine';
import { useIncomingFile } from '../../../../../contexts/IncomingFileContext';

type DrawTool = 'rect' | 'brush';
type MaskStyle = 'mosaic' | 'black' | 'white';

interface Point {
  x: number;
  y: number;
}

type MaskOperation =
  | {
      kind: 'rect';
      style: MaskStyle;
      blockSize: number;
      x: number;
      y: number;
      w: number;
      h: number;
    }
  | {
      kind: 'brush';
      style: MaskStyle;
      blockSize: number;
      brushSize: number;
      points: Point[];
    };

interface WatermarkConfig {
  enabled: boolean;
  text: string;
  opacity: number; // 0.08 ~ 0.6
  fontSize: number; // 14 ~ 56
  color: string;
}

const WATERMARK_PRESETS = [
  '仅限办理 XX 业务使用，他用无效',
  '仅限本人实名认证使用，复印无效',
  '仅限入职备案审核使用，他用无效',
  '仅限房屋租赁签约使用，严禁挪用'
];

/**
 * 构建整张原图的马赛克缓存 Canvas（按颗粒大小）
 */
function buildMosaicLayer(
  img: HTMLImageElement,
  w: number,
  h: number,
  blockSize: number
): HTMLCanvasElement {
  const safeBlock = Math.max(4, Math.round(blockSize));
  const smallW = Math.max(1, Math.ceil(w / safeBlock));
  const smallH = Math.max(1, Math.ceil(h / safeBlock));

  const small = document.createElement('canvas');
  small.width = smallW;
  small.height = smallH;
  const sctx = small.getContext('2d')!;
  sctx.imageSmoothingEnabled = true;
  sctx.drawImage(img, 0, 0, smallW, smallH);

  const layer = document.createElement('canvas');
  layer.width = w;
  layer.height = h;
  const lctx = layer.getContext('2d')!;
  lctx.imageSmoothingEnabled = false;
  lctx.drawImage(small, 0, 0, smallW, smallH, 0, 0, w, h);
  return layer;
}

/**
 * 将原图 + 打码操作栈 + 可选防盗水印绘制到指定 Canvas
 */
function renderCompositeCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  operations: MaskOperation[],
  activeOp: MaskOperation | null,
  watermark: WatermarkConfig
): void {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const mosaicCache = new Map<number, HTMLCanvasElement>();
  const getMosaic = (blockSize: number) => {
    const key = Math.max(4, Math.round(blockSize));
    let cached = mosaicCache.get(key);
    if (!cached) {
      cached = buildMosaicLayer(img, w, h, key);
      mosaicCache.set(key, cached);
    }
    return cached;
  };

  const allOps = activeOp ? [...operations, activeOp] : operations;

  for (const op of allOps) {
    ctx.save();
    if (op.kind === 'rect') {
      const rx = Math.min(op.x, op.x + op.w);
      const ry = Math.min(op.y, op.y + op.h);
      const rw = Math.abs(op.w);
      const rh = Math.abs(op.h);
      if (rw > 1 && rh > 1) {
        if (op.style === 'mosaic') {
          ctx.beginPath();
          ctx.rect(rx, ry, rw, rh);
          ctx.clip();
          ctx.drawImage(getMosaic(op.blockSize), 0, 0);
        } else {
          ctx.fillStyle = op.style === 'black' ? '#111111' : '#FFFFFF';
          ctx.fillRect(rx, ry, rw, rh);
        }
      }
    } else if (op.points.length > 0) {
      if (op.style === 'mosaic') {
        // 用临时遮罩合成精确的马赛克涂抹路径
        const maskCanvas = document.createElement('canvas');
        maskCanvas.width = w;
        maskCanvas.height = h;
        const mctx = maskCanvas.getContext('2d')!;
        mctx.lineCap = 'round';
        mctx.lineJoin = 'round';
        mctx.lineWidth = op.brushSize;
        mctx.strokeStyle = '#000';
        mctx.fillStyle = '#000';
        if (op.points.length === 1) {
          mctx.beginPath();
          mctx.arc(
            op.points[0].x,
            op.points[0].y,
            op.brushSize / 2,
            0,
            Math.PI * 2
          );
          mctx.fill();
        } else {
          mctx.beginPath();
          mctx.moveTo(op.points[0].x, op.points[0].y);
          for (let i = 1; i < op.points.length; i++) {
            mctx.lineTo(op.points[i].x, op.points[i].y);
          }
          mctx.stroke();
        }
        mctx.globalCompositeOperation = 'source-in';
        mctx.drawImage(getMosaic(op.blockSize), 0, 0);
        ctx.drawImage(maskCanvas, 0, 0);
      } else {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = op.brushSize;
        ctx.strokeStyle = op.style === 'black' ? '#111111' : '#FFFFFF';
        ctx.fillStyle = ctx.strokeStyle;
        if (op.points.length === 1) {
          ctx.beginPath();
          ctx.arc(
            op.points[0].x,
            op.points[0].y,
            op.brushSize / 2,
            0,
            Math.PI * 2
          );
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(op.points[0].x, op.points[0].y);
          for (let i = 1; i < op.points.length; i++) {
            ctx.lineTo(op.points[i].x, op.points[i].y);
          }
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // 若正在拖拽矩形框，画一条清晰虚线边框辅助定位
  if (activeOp && activeOp.kind === 'rect') {
    const rx = Math.min(activeOp.x, activeOp.x + activeOp.w);
    const ry = Math.min(activeOp.y, activeOp.y + activeOp.h);
    const rw = Math.abs(activeOp.w);
    const rh = Math.abs(activeOp.h);
    ctx.save();
    ctx.strokeStyle = '#5ca83e';
    ctx.lineWidth = Math.max(2, Math.round(Math.max(w, h) / 450));
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.restore();
  }

  // 证件防盗斜向网格水印
  if (watermark.enabled && watermark.text.trim()) {
    ctx.save();
    const scaleFactor = Math.max(0.7, Math.min(w, h) / 900);
    const actualFontSize = Math.round(watermark.fontSize * scaleFactor);
    ctx.font = `700 ${actualFontSize}px "Microsoft YaHei", "PingFang SC", sans-serif`;
    ctx.fillStyle = watermark.color;
    ctx.globalAlpha = watermark.opacity;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const textWidth = ctx.measureText(watermark.text).width;
    const stepX = Math.max(
      textWidth + actualFontSize * 2.4,
      actualFontSize * 7
    );
    const stepY = Math.max(actualFontSize * 4.5, 110 * scaleFactor);

    const diag = Math.hypot(w, h);
    ctx.translate(w / 2, h / 2);
    ctx.rotate((-28 * Math.PI) / 180);

    for (let y = -diag; y <= diag; y += stepY) {
      const rowOffset = Math.round(y / stepY) % 2 === 0 ? 0 : stepX / 2;
      for (let x = -diag; x <= diag; x += stepX) {
        ctx.fillText(watermark.text, x + rowOffset, y);
      }
    }
    ctx.restore();
  }
}

export default function PrivacyMosaic() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const inputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { consumeIncomingFiles } = useIncomingFile();

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [imgSize, setImgSize] = useState<{ w: number; h: number } | null>(null);

  const [drawTool, setDrawTool] = useState<DrawTool>('rect');
  const [maskStyle, setMaskStyle] = useState<MaskStyle>('mosaic');
  const [blockSize, setBlockSize] = useState<number>(18);
  const [brushSize, setBrushSize] = useState<number>(36);

  const [operations, setOperations] = useState<MaskOperation[]>([]);
  const [activeOp, setActiveOp] = useState<MaskOperation | null>(null);
  const drawingRef = useRef(false);

  const [wmEnabled, setWmEnabled] = useState<boolean>(false);
  const [wmText, setWmText] = useState<string>(WATERMARK_PRESETS[0]);
  const [wmOpacity, setWmOpacity] = useState<number>(24);
  const [wmFontSize, setWmFontSize] = useState<number>(26);
  const [wmColor, setWmColor] = useState<string>('#374151');

  const [saving, setSaving] = useState(false);
  const [savedPath, setSavedPath] = useState('');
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
    setOperations([]);
    setActiveOp(null);

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      setLoadedImage(img);
      setImgSize({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError('图片加载失败，请重试。');
    };
    img.src = url;
  }, []);

  // 自动接管传入图片
  useEffect(() => {
    const incoming = consumeIncomingFiles();
    const firstImage = incoming.find((f) => f.type.startsWith('image/'));
    if (firstImage) loadFile(firstImage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 监听 Ctrl+V 粘贴图片 & Ctrl+Z 撤销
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
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
        ) {
          return;
        }
        e.preventDefault();
        setOperations((prev) => prev.slice(0, -1));
      }
    };
    window.addEventListener('paste', onPaste);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [loadFile]);

  // 实时重绘 Canvas
  useEffect(() => {
    if (!loadedImage || !canvasRef.current) return;
    renderCompositeCanvas(
      canvasRef.current,
      loadedImage,
      operations,
      activeOp,
      {
        enabled: wmEnabled,
        text: wmText,
        opacity: wmOpacity / 100,
        fontSize: wmFontSize,
        color: wmColor
      }
    );
  }, [
    loadedImage,
    operations,
    activeOp,
    wmEnabled,
    wmText,
    wmOpacity,
    wmFontSize,
    wmColor
  ]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!loadedImage || !canvasRef.current) return;
    canvasRef.current.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCanvasPoint(e);

    // 根据图片分辨率自动按比例放大画笔与马赛克颗粒，保证大图手感一致
    const scaleFactor = Math.max(
      1,
      Math.max(loadedImage.naturalWidth, loadedImage.naturalHeight) / 1000
    );

    if (drawTool === 'rect') {
      setActiveOp({
        kind: 'rect',
        style: maskStyle,
        blockSize: Math.round(blockSize * scaleFactor),
        x: pt.x,
        y: pt.y,
        w: 0,
        h: 0
      });
    } else {
      setActiveOp({
        kind: 'brush',
        style: maskStyle,
        blockSize: Math.round(blockSize * scaleFactor),
        brushSize: Math.round(brushSize * scaleFactor),
        points: [pt]
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const pt = getCanvasPoint(e);
    setActiveOp((prev) => {
      if (!prev) return null;
      if (prev.kind === 'rect') {
        return { ...prev, w: pt.x - prev.x, h: pt.y - prev.y };
      }
      return { ...prev, points: [...prev.points, pt] };
    });
  };

  const finishDrawing = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    setActiveOp((current) => {
      if (current) {
        const valid =
          current.kind === 'brush'
            ? current.points.length > 0
            : Math.abs(current.w) > 3 && Math.abs(current.h) > 3;
        if (valid) {
          setOperations((prev) => [...prev, current]);
        }
      }
      return null;
    });
  };

  const handleSave = async () => {
    if (!loadedImage || !sourceFile) return;
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    setSavedPath('');
    try {
      const exportCanvas = document.createElement('canvas');
      renderCompositeCanvas(exportCanvas, loadedImage, operations, null, {
        enabled: wmEnabled,
        text: wmText,
        opacity: wmOpacity / 100,
        fontSize: wmFontSize,
        color: wmColor
      });

      const blob = await new Promise<Blob>((resolve, reject) => {
        exportCanvas.toBlob((b) => {
          if (b) resolve(b);
          else reject(new Error('导出图片失败'));
        }, 'image/png');
      });

      const baseName = stripExtension(sourceFile.name);
      const outFile = new File([blob], `${baseName}_隐私保护.png`, {
        type: 'image/png'
      });
      const res = await saveOutputFile(outFile);
      if (res.saved) {
        if (res.filePath) setSavedPath(res.filePath);
        setStatusMsg(
          `已保存高清 PNG（${exportCanvas.width} × ${
            exportCanvas.height
          } px，${(outFile.size / 1024).toFixed(1)} KB）。`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存图片失败。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={2.5} id="tool">
      {/* 1. 图片导入 */}
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            mb={1.5}
          >
            <Typography fontSize={15.5} fontWeight={700}>
              1. 导入需要打码或加水印的图片 / 证件照
            </Typography>
            {sourceFile && (
              <Stack direction="row" spacing={1} alignItems="center">
                {imgSize && (
                  <Chip
                    size="small"
                    variant="outlined"
                    label={`${imgSize.w} × ${imgSize.h} px`}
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
                icon="mdi:shield-lock-outline"
                fontSize={44}
                color={theme.palette.primary.main}
              />
              <Typography fontWeight={700} fontSize={15.5} mt={1}>
                点击选择图片、拖入此处，或直接 Ctrl+V 粘贴截图
              </Typography>
              <Typography fontSize={13} color="text.secondary" mt={0.5}>
                支持框选/涂抹马赛克遮挡敏感信息，并一键铺满防盗用斜向证件水印 ·
                纯离线不上传
              </Typography>
            </Box>
          ) : (
            <Chip
              icon={<Icon icon="mdi:image-check-outline" fontSize={18} />}
              label={`${sourceFile.name} · 已添加 ${operations.length} 处打码`}
              color="primary"
              variant="outlined"
              sx={{ fontWeight: 600 }}
            />
          )}
        </CardContent>
      </Card>

      {loadedImage && (
        <>
          {/* 2. 打码工具栏 + 防盗水印配置 */}
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Grid container spacing={2.5} alignItems="center">
                <Grid item xs={12} md={4}>
                  <Typography fontSize={13.5} fontWeight={700} mb={1}>
                    绘制方式
                  </Typography>
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    fullWidth
                    value={drawTool}
                    onChange={(_, v: DrawTool | null) => {
                      if (v) setDrawTool(v);
                    }}
                  >
                    <ToggleButton value="rect">
                      <Icon
                        icon="mdi:selection-drag"
                        style={{ marginRight: 6 }}
                      />
                      矩形框选
                    </ToggleButton>
                    <ToggleButton value="brush">
                      <Icon
                        icon="mdi:brush-variant"
                        style={{ marginRight: 6 }}
                      />
                      自由涂抹
                    </ToggleButton>
                  </ToggleButtonGroup>
                </Grid>

                <Grid item xs={12} md={4}>
                  <Typography fontSize={13.5} fontWeight={700} mb={1}>
                    打码样式
                  </Typography>
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    fullWidth
                    value={maskStyle}
                    onChange={(_, v: MaskStyle | null) => {
                      if (v) setMaskStyle(v);
                    }}
                  >
                    <ToggleButton value="mosaic">像素马赛克</ToggleButton>
                    <ToggleButton value="black">黑色涂盖</ToggleButton>
                    <ToggleButton value="white">白色遮盖</ToggleButton>
                  </ToggleButtonGroup>
                </Grid>

                <Grid item xs={12} md={4}>
                  <Stack spacing={1}>
                    {maskStyle === 'mosaic' && (
                      <Box>
                        <Stack direction="row" justifyContent="space-between">
                          <Typography fontSize={12.5} fontWeight={600}>
                            马赛克颗粒大小
                          </Typography>
                          <Typography
                            fontSize={12.5}
                            color="primary"
                            fontWeight={700}
                          >
                            {blockSize} px
                          </Typography>
                        </Stack>
                        <Slider
                          size="small"
                          value={blockSize}
                          min={6}
                          max={48}
                          onChange={(_, v) => setBlockSize(v as number)}
                        />
                      </Box>
                    )}
                    {drawTool === 'brush' && (
                      <Box>
                        <Stack direction="row" justifyContent="space-between">
                          <Typography fontSize={12.5} fontWeight={600}>
                            涂抹画笔粗细
                          </Typography>
                          <Typography
                            fontSize={12.5}
                            color="primary"
                            fontWeight={700}
                          >
                            {brushSize} px
                          </Typography>
                        </Stack>
                        <Slider
                          size="small"
                          value={brushSize}
                          min={12}
                          max={80}
                          onChange={(_, v) => setBrushSize(v as number)}
                        />
                      </Box>
                    )}
                  </Stack>
                </Grid>
              </Grid>

              {/* 防盗水印设置区 */}
              <Box
                mt={2.5}
                p={2}
                sx={{
                  borderRadius: '12px',
                  backgroundColor: isDark
                    ? 'rgba(255,255,255,0.03)'
                    : '#FAF7EE',
                  border: isDark
                    ? '1px solid rgba(255,255,255,0.1)'
                    : '1px solid rgba(58,53,46,0.12)'
                }}
              >
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  flexWrap="wrap"
                >
                  <FormControlLabel
                    control={
                      <Switch
                        checked={wmEnabled}
                        onChange={(e) => setWmEnabled(e.target.checked)}
                      />
                    }
                    label={
                      <Typography fontWeight={700} fontSize={14.5}>
                        开启证件防盗水印（全图斜向网格平铺）
                      </Typography>
                    }
                  />
                  {wmEnabled && (
                    <Stack direction="row" spacing={0.8}>
                      {[
                        { label: '深灰', value: '#374151' },
                        { label: '纯白', value: '#FFFFFF' },
                        { label: '警示红', value: '#DC2626' }
                      ].map((c) => (
                        <Chip
                          key={c.value}
                          size="small"
                          label={c.label}
                          variant={wmColor === c.value ? 'filled' : 'outlined'}
                          color={wmColor === c.value ? 'primary' : 'default'}
                          onClick={() => setWmColor(c.value)}
                        />
                      ))}
                    </Stack>
                  )}
                </Stack>

                {wmEnabled && (
                  <Stack spacing={1.8} mt={1.5}>
                    <TextField
                      fullWidth
                      size="small"
                      label="防盗水印文字"
                      value={wmText}
                      onChange={(e) => setWmText(e.target.value)}
                      placeholder="例如：仅限办理 XX 业务使用，他用无效"
                    />
                    <Stack
                      direction="row"
                      spacing={1}
                      flexWrap="wrap"
                      useFlexGap
                    >
                      {WATERMARK_PRESETS.map((presetText) => (
                        <Chip
                          key={presetText}
                          size="small"
                          label={presetText}
                          onClick={() => setWmText(presetText)}
                          sx={{ cursor: 'pointer' }}
                        />
                      ))}
                    </Stack>
                    <Grid container spacing={3}>
                      <Grid item xs={12} sm={6}>
                        <Stack direction="row" justifyContent="space-between">
                          <Typography fontSize={12.5} fontWeight={600}>
                            水印不透明度
                          </Typography>
                          <Typography
                            fontSize={12.5}
                            color="primary"
                            fontWeight={700}
                          >
                            {wmOpacity}%
                          </Typography>
                        </Stack>
                        <Slider
                          size="small"
                          value={wmOpacity}
                          min={8}
                          max={60}
                          onChange={(_, v) => setWmOpacity(v as number)}
                        />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <Stack direction="row" justifyContent="space-between">
                          <Typography fontSize={12.5} fontWeight={600}>
                            水印字号大小
                          </Typography>
                          <Typography
                            fontSize={12.5}
                            color="primary"
                            fontWeight={700}
                          >
                            {wmFontSize} px
                          </Typography>
                        </Stack>
                        <Slider
                          size="small"
                          value={wmFontSize}
                          min={14}
                          max={52}
                          onChange={(_, v) => setWmFontSize(v as number)}
                        />
                      </Grid>
                    </Grid>
                  </Stack>
                )}
              </Box>
            </CardContent>
          </Card>

          {/* 3. 交互式打码画布 & 导出 */}
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                justifyContent="space-between"
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                spacing={1.2}
                mb={1.5}
              >
                <Typography fontSize={15} fontWeight={700}>
                  3. 在下方图片上按住鼠标拖拽即可打码（支持 Ctrl+Z 撤销）
                </Typography>
                <Stack direction="row" spacing={1}>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={operations.length === 0}
                    onClick={() => setOperations((prev) => prev.slice(0, -1))}
                    startIcon={<Icon icon="mdi:undo" />}
                  >
                    撤销上一步
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    disabled={operations.length === 0}
                    onClick={() => setOperations([])}
                    startIcon={<Icon icon="mdi:restore" />}
                  >
                    重置打码
                  </Button>
                </Stack>
              </Stack>

              <Box
                sx={{
                  p: 1.5,
                  borderRadius: '12px',
                  border: isDark
                    ? '1px solid rgba(255,255,255,0.12)'
                    : '1px solid rgba(58,53,46,0.14)',
                  backgroundColor: isDark ? '#111511' : '#F3F1E8',
                  display: 'flex',
                  justifyContent: 'center',
                  overflow: 'auto',
                  mb: 2.5
                }}
              >
                <Box
                  component="canvas"
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={finishDrawing}
                  onPointerCancel={finishDrawing}
                  sx={{
                    maxWidth: '100%',
                    maxHeight: 580,
                    height: 'auto',
                    width: 'auto',
                    cursor: 'crosshair',
                    touchAction: 'none',
                    borderRadius: '6px',
                    boxShadow: '0 4px 16px rgba(0,0,0,0.12)'
                  }}
                />
              </Box>

              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1.5}
                alignItems={{ xs: 'stretch', sm: 'center' }}
              >
                <Button
                  variant="contained"
                  size="large"
                  disabled={saving}
                  onClick={handleSave}
                  startIcon={
                    saving ? (
                      <CircularProgress size={18} color="inherit" />
                    ) : (
                      <Icon icon="mdi:download" fontSize={20} />
                    )
                  }
                  sx={{ borderRadius: '12px', px: 3.5, py: 1.2 }}
                >
                  {saving ? '正在保存高清 PNG...' : '保存高清 PNG'}
                </Button>

                {savedPath && (
                  <Button
                    variant="outlined"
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
