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
  LinearProgress,
  Slider,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import { PDFDocument, PDFImage } from 'pdf-lib';
import { saveOutputFile, showFileInFolder } from '@utils/desktopBridge';
import { useIncomingFile } from '../../../../contexts/IncomingFileContext';

type WatermarkLayout = 'tile' | 'center';

interface ColorOption {
  label: string;
  value: string;
}

const COLOR_OPTIONS: ColorOption[] = [
  { label: '商务灰', value: '#4B5563' },
  { label: '警示红', value: '#DC2626' },
  { label: '科技蓝', value: '#2563EB' },
  { label: '印章绿', value: '#16A34A' }
];

const TEXT_PRESETS = [
  '仅供内部审阅 · 禁止外传',
  '机密文档 · 严禁复制传播',
  '仅限本次报销 / 备案使用',
  '草稿样本 · 仅供参考'
];

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

interface WatermarkConfig {
  text: string;
  fontSize: number;
  opacity: number;
  angle: number;
  color: string;
  layout: WatermarkLayout;
}

/**
 * 利用离屏 Canvas 渲染高清透明 PNG 水印图层，100% 完美支持中文字符与多样式，无需额外字体包。
 */
async function createWatermarkPngBytes(
  pageWidth: number,
  pageHeight: number,
  config: WatermarkConfig
): Promise<Uint8Array> {
  const maxEdge = 2200;
  const scale = Math.min(2, maxEdge / Math.max(pageWidth, pageHeight));
  const canvasW = Math.max(1, Math.round(pageWidth * scale));
  const canvasH = Math.max(1, Math.round(pageHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('浏览器 Canvas 初始化失败');
  }

  ctx.clearRect(0, 0, canvasW, canvasH);
  ctx.fillStyle = config.color;
  ctx.globalAlpha = config.opacity;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const rad = (config.angle * Math.PI) / 180;
  const fontFamily =
    '"Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", system-ui, sans-serif';

  if (config.layout === 'center') {
    // 中央大水印自动放大并在必要时缩放适配页面宽度
    let fontPx = Math.round(config.fontSize * 1.75 * scale);
    ctx.font = `700 ${fontPx}px ${fontFamily}`;
    const maxTextWidth = Math.hypot(canvasW, canvasH) * 0.72;
    const measured = ctx.measureText(config.text).width;
    if (measured > maxTextWidth && measured > 0) {
      fontPx = Math.max(16, Math.floor((fontPx * maxTextWidth) / measured));
      ctx.font = `700 ${fontPx}px ${fontFamily}`;
    }

    ctx.save();
    ctx.translate(canvasW / 2, canvasH / 2);
    ctx.rotate(rad);
    ctx.fillText(config.text, 0, 0);
    ctx.restore();
  } else {
    // 全页斜向交错平铺
    const fontPx = Math.max(12, Math.round(config.fontSize * scale));
    ctx.font = `600 ${fontPx}px ${fontFamily}`;
    const textW = ctx.measureText(config.text).width;

    const stepX = Math.max(textW + fontPx * 2.6, 180 * scale);
    const stepY = Math.max(fontPx * 4.4, 120 * scale);

    // 围绕画布中心旋转坐标系，确保旋转后仍完全覆盖四角
    const diag = Math.hypot(canvasW, canvasH);
    const halfDiag = diag / 2 + Math.max(stepX, stepY);

    ctx.save();
    ctx.translate(canvasW / 2, canvasH / 2);
    ctx.rotate(rad);

    let rowIndex = 0;
    for (let y = -halfDiag; y <= halfDiag; y += stepY) {
      const offsetX = rowIndex % 2 === 0 ? 0 : stepX / 2;
      for (let x = -halfDiag - stepX; x <= halfDiag + stepX; x += stepX) {
        ctx.fillText(config.text, x + offsetX, y);
      }
      rowIndex++;
    }
    ctx.restore();
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('水印图层渲染失败'))),
      'image/png'
    );
  });

  const buffer = await blob.arrayBuffer();
  return new Uint8Array(buffer);
}

export default function PdfWatermark() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const inputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const { consumeIncomingFiles } = useIncomingFile();

  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);

  const [text, setText] = useState<string>('仅供内部审阅 · 禁止外传');
  const [fontSize, setFontSize] = useState<number>(26);
  const [opacity, setOpacity] = useState<number>(0.2);
  const [angle, setAngle] = useState<number>(-45);
  const [color, setColor] = useState<string>(COLOR_OPTIONS[0].value);
  const [layout, setLayout] = useState<WatermarkLayout>('tile');

  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [savedPath, setSavedPath] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const loadPdfFile = useCallback(async (picked: File) => {
    if (!isPdfFile(picked)) {
      setError('请选择有效的 PDF 文件（.pdf）。');
      return;
    }
    setError(null);
    setInfoNote(null);
    setResultFile(null);
    setSavedPath('');
    setFile(picked);
    setPageCount(0);

    try {
      const buf = await picked.arrayBuffer();
      const doc = await PDFDocument.load(buf);
      setPageCount(doc.getPageCount());
    } catch {
      setError('无法读取该 PDF，文件可能已加密受保护或格式损坏。');
    }
  }, []);

  useEffect(() => {
    const incoming = consumeIncomingFiles();
    const pdf = incoming.find(isPdfFile);
    if (pdf) {
      void loadPdfFile(pdf);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 实时绘制 A4 缩略预览（所见即所得）
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const previewW = 298;
    const previewH = 421;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = previewW * dpr;
    canvas.height = previewH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 模拟白纸与正文占位线
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, previewW, previewH);
    ctx.fillStyle = '#E5E7EB';
    ctx.fillRect(28, 36, 130, 12);
    for (let i = 0; i < 11; i++) {
      const lineW = i % 4 === 3 ? 170 : 242;
      ctx.fillRect(28, 68 + i * 26, lineW, 6);
    }

    const trimmed = text.trim();
    if (!trimmed) return;

    const scale = previewW / 595.28;
    const rad = (angle * Math.PI) / 180;
    const fontFamily =
      '"Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", system-ui, sans-serif';

    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (layout === 'center') {
      let px = Math.max(8, Math.round(fontSize * 1.75 * scale));
      ctx.font = `700 ${px}px ${fontFamily}`;
      const maxW = Math.hypot(previewW, previewH) * 0.72;
      const measured = ctx.measureText(trimmed).width;
      if (measured > maxW && measured > 0) {
        px = Math.max(8, Math.floor((px * maxW) / measured));
        ctx.font = `700 ${px}px ${fontFamily}`;
      }
      ctx.translate(previewW / 2, previewH / 2);
      ctx.rotate(rad);
      ctx.fillText(trimmed, 0, 0);
    } else {
      const px = Math.max(7, Math.round(fontSize * scale));
      ctx.font = `600 ${px}px ${fontFamily}`;
      const textW = ctx.measureText(trimmed).width;
      const stepX = Math.max(textW + px * 2.6, 180 * scale);
      const stepY = Math.max(px * 4.4, 120 * scale);
      const halfDiag =
        Math.hypot(previewW, previewH) / 2 + Math.max(stepX, stepY);

      ctx.translate(previewW / 2, previewH / 2);
      ctx.rotate(rad);
      let row = 0;
      for (let y = -halfDiag; y <= halfDiag; y += stepY) {
        const offsetX = row % 2 === 0 ? 0 : stepX / 2;
        for (let x = -halfDiag - stepX; x <= halfDiag + stepX; x += stepX) {
          ctx.fillText(trimmed, x + offsetX, y);
        }
        row++;
      }
    }
    ctx.restore();
  }, [text, fontSize, opacity, angle, color, layout]);

  const handleApplyWatermark = async () => {
    if (!file) return;
    const trimmed = text.trim();
    if (!trimmed) {
      setError('请输入水印文字内容。');
      return;
    }

    setLoading(true);
    setError(null);
    setInfoNote(null);
    setResultFile(null);
    setSavedPath('');

    try {
      setProgressText('正在加载 PDF 文档...');
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer);
      const pages = pdfDoc.getPages();

      // 按页面尺寸缓存已嵌入的透明 PNG 水印，同尺寸页面直接复用，极大提升多页处理速度
      const embeddedCache = new Map<string, PDFImage>();

      for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        const { width, height } = page.getSize();
        const cacheKey = `${Math.round(width)}x${Math.round(height)}`;

        setProgressText(`正在为第 ${i + 1} / ${pages.length} 页添加水印...`);

        let wmImage = embeddedCache.get(cacheKey);
        if (!wmImage) {
          const pngBytes = await createWatermarkPngBytes(width, height, {
            text: trimmed,
            fontSize,
            opacity,
            angle,
            color,
            layout
          });
          wmImage = await pdfDoc.embedPng(pngBytes);
          embeddedCache.set(cacheKey, wmImage);
        }

        page.drawImage(wmImage, {
          x: 0,
          y: 0,
          width,
          height
        });
      }

      setProgressText('正在保存带水印的 PDF...');
      const outBytes = await pdfDoc.save();
      const baseName = file.name.replace(/\.pdf$/i, '');
      const outFile = new File(
        [new Uint8Array(outBytes)],
        `${baseName}-已加水印.pdf`,
        {
          type: 'application/pdf'
        }
      );

      setResultFile(outFile);
      setInfoNote(
        `已为全部 ${pages.length} 页添加「${trimmed}」防盗水印（${
          layout === 'tile' ? '全页斜向平铺' : '页面中央大水印'
        }）。`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '添加水印失败，请检查 PDF 文件是否加密或受损。'
      );
    } finally {
      setLoading(false);
      setProgressText('');
    }
  };

  const handleSave = async () => {
    if (!resultFile) return;
    setSaving(true);
    try {
      const res = await saveOutputFile(resultFile);
      if (res.saved && res.filePath) {
        setSavedPath(res.filePath);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={2.5} id="tool">
      {/* 1. 选择 PDF */}
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            mb={1.5}
          >
            <Typography fontSize={15.5} fontWeight={700}>
              1. 选择需要加水印的 PDF 文件
            </Typography>
            {file && (
              <Button
                size="small"
                color="secondary"
                onClick={() => {
                  setFile(null);
                  setPageCount(0);
                  setResultFile(null);
                  setSavedPath('');
                  setError(null);
                  setInfoNote(null);
                }}
              >
                清除文件
              </Button>
            )}
          </Stack>

          <input
            ref={inputRef}
            type="file"
            accept=".pdf,application/pdf"
            style={{ display: 'none' }}
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (picked) void loadPdfFile(picked);
              e.target.value = '';
            }}
          />

          <Box
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) void loadPdfFile(dropped);
            }}
            sx={{
              p: 3,
              borderRadius: '14px',
              border: `2px dashed ${
                file
                  ? theme.palette.primary.main
                  : isDark
                    ? 'rgba(182, 206, 174, 0.28)'
                    : 'rgba(58, 53, 46, 0.22)'
              }`,
              backgroundColor: file
                ? alpha(theme.palette.primary.main, isDark ? 0.12 : 0.06)
                : isDark
                  ? 'rgba(21, 26, 21, 0.5)'
                  : '#FAF7EE',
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
              icon={file ? 'mdi:file-pdf-box' : 'mdi:cloud-upload-outline'}
              fontSize={40}
              color={theme.palette.primary.main}
            />
            {file ? (
              <Stack spacing={0.5} alignItems="center" mt={1}>
                <Chip
                  label={`${file.name} (${formatSize(file.size)}${
                    pageCount > 0 ? ` · 共 ${pageCount} 页` : ''
                  })`}
                  color="primary"
                  variant="outlined"
                  sx={{ fontWeight: 600 }}
                />
                <Typography fontSize={12.5} color="text.secondary">
                  点击此处可更换其他 PDF 文件
                </Typography>
              </Stack>
            ) : (
              <>
                <Typography fontWeight={700} fontSize={15} mt={1}>
                  点击选择本地 PDF，或直接将文件拖放到此处
                </Typography>
                <Typography fontSize={13} color="text.secondary" mt={0.5}>
                  支持任意中文 / 英文 / 符号水印 ·
                  全程离线本地处理，文件不离本机
                </Typography>
              </>
            )}
          </Box>
        </CardContent>
      </Card>

      {/* 2. 水印参数 + 实时效果预览 */}
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Typography fontSize={15.5} fontWeight={700} mb={2}>
            2. 水印样式设置与实时预览
          </Typography>

          <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} mb={3}>
            {/* 左侧参数表单 */}
            <Stack spacing={2.2} sx={{ flex: 1 }}>
              <Box>
                <TextField
                  fullWidth
                  size="small"
                  label="水印文字内容"
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    setResultFile(null);
                  }}
                  placeholder="请输入需要添加的中文或英文水印"
                />
                <Stack
                  direction="row"
                  spacing={0.8}
                  mt={1}
                  flexWrap="wrap"
                  useFlexGap
                >
                  {TEXT_PRESETS.map((preset) => (
                    <Chip
                      key={preset}
                      size="small"
                      label={preset}
                      variant={text === preset ? 'filled' : 'outlined'}
                      color={text === preset ? 'primary' : 'default'}
                      onClick={() => {
                        setText(preset);
                        setResultFile(null);
                      }}
                      sx={{ cursor: 'pointer', fontSize: 12 }}
                    />
                  ))}
                </Stack>
              </Box>

              {/* 排版方式 */}
              <Box>
                <Typography fontSize={13.5} fontWeight={600} mb={0.8}>
                  水印排版方式
                </Typography>
                <ToggleButtonGroup
                  exclusive
                  fullWidth
                  size="small"
                  value={layout}
                  onChange={(_, val: WatermarkLayout | null) => {
                    if (val) {
                      setLayout(val);
                      setResultFile(null);
                    }
                  }}
                >
                  <ToggleButton value="tile" sx={{ py: 0.9 }}>
                    <Icon
                      icon="mdi:grid"
                      fontSize={18}
                      style={{ marginRight: 6 }}
                    />
                    全页斜向平铺（防裁剪）
                  </ToggleButton>
                  <ToggleButton value="center" sx={{ py: 0.9 }}>
                    <Icon
                      icon="mdi:format-align-center"
                      fontSize={18}
                      style={{ marginRight: 6 }}
                    />
                    页面中央大水印
                  </ToggleButton>
                </ToggleButtonGroup>
              </Box>

              {/* 颜色选择 */}
              <Box>
                <Typography fontSize={13.5} fontWeight={600} mb={0.8}>
                  水印颜色
                </Typography>
                <Stack direction="row" spacing={1.2} flexWrap="wrap" useFlexGap>
                  {COLOR_OPTIONS.map((opt) => {
                    const selected = color === opt.value;
                    return (
                      <Button
                        key={opt.value}
                        size="small"
                        variant={selected ? 'contained' : 'outlined'}
                        onClick={() => {
                          setColor(opt.value);
                          setResultFile(null);
                        }}
                        sx={{
                          borderRadius: '10px',
                          borderColor: opt.value,
                          backgroundColor: selected ? opt.value : 'transparent',
                          color: selected ? '#FFFFFF' : opt.value,
                          '&:hover': {
                            borderColor: opt.value,
                            backgroundColor: selected
                              ? opt.value
                              : alpha(opt.value, 0.1)
                          }
                        }}
                      >
                        <Box
                          sx={{
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            backgroundColor: selected ? '#FFFFFF' : opt.value,
                            mr: 0.8
                          }}
                        />
                        {opt.label}
                      </Button>
                    );
                  })}
                </Stack>
              </Box>

              {/* 字号与透明度 */}
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2.5}>
                <Box sx={{ flex: 1 }}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography fontSize={13.5} fontWeight={600}>
                      字号大小
                    </Typography>
                    <Typography fontSize={13} color="primary" fontWeight={700}>
                      {fontSize} px
                    </Typography>
                  </Stack>
                  <Slider
                    value={fontSize}
                    min={14}
                    max={64}
                    step={2}
                    onChange={(_, val) => {
                      setFontSize(val as number);
                      setResultFile(null);
                    }}
                  />
                </Box>

                <Box sx={{ flex: 1 }}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography fontSize={13.5} fontWeight={600}>
                      透明度
                    </Typography>
                    <Typography fontSize={13} color="primary" fontWeight={700}>
                      {Math.round(opacity * 100)}%
                    </Typography>
                  </Stack>
                  <Slider
                    value={opacity}
                    min={0.08}
                    max={0.5}
                    step={0.02}
                    onChange={(_, val) => {
                      setOpacity(val as number);
                      setResultFile(null);
                    }}
                  />
                </Box>
              </Stack>

              {/* 旋转角度 */}
              <Box>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                >
                  <Typography fontSize={13.5} fontWeight={600}>
                    旋转角度
                  </Typography>
                  <Stack direction="row" spacing={0.6} alignItems="center">
                    {[-45, -30, 0, 30, 45].map((presetAngle) => (
                      <Chip
                        key={presetAngle}
                        size="small"
                        label={`${presetAngle}°`}
                        variant={angle === presetAngle ? 'filled' : 'outlined'}
                        color={angle === presetAngle ? 'primary' : 'default'}
                        onClick={() => {
                          setAngle(presetAngle);
                          setResultFile(null);
                        }}
                        sx={{ height: 22, fontSize: 11.5, cursor: 'pointer' }}
                      />
                    ))}
                    <Typography
                      fontSize={13}
                      color="primary"
                      fontWeight={700}
                      sx={{ minWidth: 38, textAlign: 'right' }}
                    >
                      {angle}°
                    </Typography>
                  </Stack>
                </Stack>
                <Slider
                  value={angle}
                  min={-90}
                  max={90}
                  step={5}
                  onChange={(_, val) => {
                    setAngle(val as number);
                    setResultFile(null);
                  }}
                />
              </Box>
            </Stack>

            {/* 右侧 A4 实时预览 */}
            <Box
              sx={{
                width: { xs: '100%', md: 240 },
                flexShrink: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                p: 1.5,
                borderRadius: '14px',
                backgroundColor: isDark ? 'rgba(21, 26, 21, 0.5)' : '#F5F2E8',
                border: isDark
                  ? '1px solid rgba(182, 206, 174, 0.16)'
                  : '1px solid rgba(58, 53, 46, 0.1)'
              }}
            >
              <Typography
                fontSize={12.5}
                fontWeight={700}
                color="text.secondary"
                mb={1}
              >
                A4 页面效果预览
              </Typography>
              <Box
                component="canvas"
                ref={previewCanvasRef}
                sx={{
                  width: 204,
                  height: 288,
                  borderRadius: '8px',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
                  backgroundColor: '#FFFFFF'
                }}
              />
            </Box>
          </Stack>

          <Button
            variant="contained"
            size="large"
            fullWidth
            disabled={loading || !file || !text.trim()}
            onClick={handleApplyWatermark}
            startIcon={
              loading ? (
                <CircularProgress size={18} color="inherit" />
              ) : (
                <Icon icon="mdi:watermark" fontSize={22} />
              )
            }
            sx={{ py: 1.3, fontSize: 15.5, borderRadius: '12px' }}
          >
            {loading
              ? progressText || '正在添加防盗水印...'
              : file
                ? '开始为 PDF 添加防盗水印'
                : '请先选择 PDF 文件'}
          </Button>

          {loading && (
            <LinearProgress sx={{ mt: 1.5, borderRadius: 999, height: 6 }} />
          )}

          {error && (
            <Alert severity="error" sx={{ mt: 2, borderRadius: '12px' }}>
              {error}
            </Alert>
          )}
          {infoNote && !error && (
            <Alert severity="success" sx={{ mt: 2, borderRadius: '12px' }}>
              {infoNote}
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* 3. 结果保存卡片 */}
      {resultFile && (
        <Card
          sx={{
            borderColor: theme.palette.primary.main,
            backgroundColor: isDark
              ? alpha(theme.palette.primary.main, 0.1)
              : '#F4FAEE'
          }}
        >
          <CardContent sx={{ p: 3 }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ xs: 'stretch', sm: 'center' }}
              spacing={2}
            >
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Box
                  sx={{
                    width: 44,
                    height: 44,
                    borderRadius: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: alpha(theme.palette.primary.main, 0.18)
                  }}
                >
                  <Icon
                    icon="mdi:file-download-outline"
                    fontSize={26}
                    color={theme.palette.primary.main}
                  />
                </Box>
                <Box>
                  <Typography fontWeight={800} fontSize={15.5}>
                    水印添加完成：{resultFile.name}
                  </Typography>
                  <Typography fontSize={13} color="text.secondary">
                    文件大小：{formatSize(resultFile.size)}
                    {savedPath ? ` · 已保存至 ${savedPath}` : ''}
                  </Typography>
                </Box>
              </Stack>

              <Stack direction="row" spacing={1.2}>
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
                <Button
                  variant="contained"
                  size="large"
                  disabled={saving}
                  onClick={handleSave}
                  startIcon={<Icon icon="mdi:download" fontSize={20} />}
                  sx={{ px: 3, borderRadius: '12px' }}
                >
                  {saving ? '保存中...' : savedPath ? '另存一份' : '保存到本地'}
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}
