import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import {
  Alert,
  alpha,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  IconButton,
  LinearProgress,
  Slider,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import { PDFDocument } from 'pdf-lib';
import { saveOutputFile, showFileInFolder } from '@utils/desktopBridge';
import { useIncomingFile } from '../../../../contexts/IncomingFileContext';

type LayoutMode = '1' | '2' | '4';
type Orientation = 'portrait' | 'landscape';

interface ImageItem {
  id: string;
  file: File;
  previewUrl: string;
  width: number;
  height: number;
}

const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;
const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|bmp|gif|avif)$/i;

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || IMAGE_EXTENSIONS.test(file.name);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('图片解码失败，请确认图片格式完整有效'));
    img.src = src;
  });
}

async function renderImageToEmbeddableBytes(
  file: File,
  previewUrl: string
): Promise<{
  bytes: Uint8Array;
  format: 'png' | 'jpg';
  width: number;
  height: number;
}> {
  const img = await loadImageElement(previewUrl);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;

  // 限制单张图片导出像素上限（约 300 DPI A4），避免超大原图导致内存暴涨
  const maxDimension = 2600;
  const ratio = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
  const targetW = Math.max(1, Math.round(naturalW * ratio));
  const targetH = Math.max(1, Math.round(naturalH * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('浏览器 Canvas 初始化失败');
  }

  const keepPng = file.type === 'image/png' || /\.png$/i.test(file.name);
  if (!keepPng) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const mime = keepPng ? 'image/png' : 'image/jpeg';
  const quality = keepPng ? undefined : 0.92;
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) =>
        b ? resolve(b) : reject(new Error(`图片「${file.name}」转码失败`)),
      mime,
      quality
    );
  });

  const buffer = await blob.arrayBuffer();
  return {
    bytes: new Uint8Array(buffer),
    format: keepPng ? 'png' : 'jpg',
    width: targetW,
    height: targetH
  };
}

export default function ImagesToA4Pdf() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const inputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<ImageItem[]>([]);
  const { consumeIncomingFiles } = useIncomingFile();

  const [items, setItems] = useState<ImageItem[]>([]);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('2');
  const [orientation, setOrientation] = useState<Orientation>('portrait');
  const [marginPt, setMarginPt] = useState<number>(28);

  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [savedPath, setSavedPath] = useState<string>('');
  const [saving, setSaving] = useState(false);

  itemsRef.current = items;

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const appendImageFiles = useCallback(async (files: File[]) => {
    const validFiles = files.filter(isImageFile);
    if (validFiles.length === 0) {
      setError(
        '未检测到受支持的图片文件（支持 PNG、JPG、WebP、BMP、GIF 等格式）。'
      );
      return;
    }

    setError(null);
    setInfoNote(null);
    setResultFile(null);
    setSavedPath('');

    const created: ImageItem[] = [];
    for (const file of validFiles) {
      const previewUrl = URL.createObjectURL(file);
      let width = 0;
      let height = 0;
      try {
        const img = await loadImageElement(previewUrl);
        width = img.naturalWidth || img.width;
        height = img.naturalHeight || img.height;
      } catch {
        // 尺寸探测失败不阻止加入，后续导出时再统一报错
      }
      created.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        file,
        previewUrl,
        width,
        height
      });
    }

    setItems((prev) => [...prev, ...created]);
  }, []);

  useEffect(() => {
    const incoming = consumeIncomingFiles();
    if (incoming.length > 0) {
      void appendImageFiles(incoming);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const perPageCount = Number(layoutMode);
  const estimatedPages = useMemo(
    () => (items.length === 0 ? 0 : Math.ceil(items.length / perPageCount)),
    [items.length, perPageCount]
  );

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setResultFile(null);
    setSavedPath('');
  };

  const handleRemove = (index: number) => {
    setItems((prev) => {
      const removed = prev[index];
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
    setResultFile(null);
    setSavedPath('');
  };

  const handleClear = () => {
    items.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    setItems([]);
    setResultFile(null);
    setSavedPath('');
    setError(null);
    setInfoNote(null);
  };

  const handleGenerate = async () => {
    if (items.length === 0) return;

    setLoading(true);
    setError(null);
    setInfoNote(null);
    setResultFile(null);
    setSavedPath('');

    try {
      const pdfDoc = await PDFDocument.create();
      const pageW = orientation === 'portrait' ? A4_WIDTH_PT : A4_HEIGHT_PT;
      const pageH = orientation === 'portrait' ? A4_HEIGHT_PT : A4_WIDTH_PT;

      const cols = layoutMode === '4' ? 2 : 1;
      const rows = layoutMode === '1' ? 1 : 2;
      const gap =
        layoutMode === '1' ? 0 : Math.max(12, Math.round(marginPt * 0.6));

      const usableW = Math.max(40, pageW - marginPt * 2);
      const usableH = Math.max(40, pageH - marginPt * 2);
      const cellW = (usableW - gap * (cols - 1)) / cols;
      const cellH = (usableH - gap * (rows - 1)) / rows;

      for (let i = 0; i < items.length; i += perPageCount) {
        const page = pdfDoc.addPage([pageW, pageH]);
        const batch = items.slice(i, i + perPageCount);

        for (let slot = 0; slot < batch.length; slot++) {
          const item = batch[slot];
          setProgressText(
            `正在处理第 ${i + slot + 1} / ${items.length} 张图片...`
          );

          const encoded = await renderImageToEmbeddableBytes(
            item.file,
            item.previewUrl
          );
          const embeddedImg =
            encoded.format === 'png'
              ? await pdfDoc.embedPng(encoded.bytes)
              : await pdfDoc.embedJpg(encoded.bytes);

          const colIdx = slot % cols;
          const rowIdx = Math.floor(slot / cols);

          // PDF 坐标原点在左下角，按从上到下、从左到右排列格子
          const cellX = marginPt + colIdx * (cellW + gap);
          const cellY = pageH - marginPt - (rowIdx + 1) * cellH - rowIdx * gap;

          const scale = Math.min(cellW / encoded.width, cellH / encoded.height);
          const drawW = encoded.width * scale;
          const drawH = encoded.height * scale;
          const drawX = cellX + (cellW - drawW) / 2;
          const drawY = cellY + (cellH - drawH) / 2;

          page.drawImage(embeddedImg, {
            x: drawX,
            y: drawY,
            width: drawW,
            height: drawH
          });
        }
      }

      setProgressText('正在封装 A4 PDF 文件...');
      const pdfBytes = await pdfDoc.save();
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(
        2,
        '0'
      )}${String(now.getDate()).padStart(2, '0')}`;
      const layoutLabel =
        layoutMode === '1'
          ? '单图'
          : layoutMode === '2'
            ? '双图发票'
            : '四图网格';
      const outName = `A4排版-${layoutLabel}-${items.length}张-${stamp}.pdf`;
      const outFile = new File([new Uint8Array(pdfBytes)], outName, {
        type: 'application/pdf'
      });

      setResultFile(outFile);
      setInfoNote(
        `已成功将 ${items.length} 张图片按「每页 ${perPageCount} 张 · ${
          orientation === 'portrait' ? '纵向' : '横向'
        } A4」排版合并，共生成 ${pdfDoc.getPageCount()} 页 PDF。`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '生成 PDF 失败，请检查所选图片是否损坏。'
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
      {/* 1. 选择与排序图片 */}
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            mb={1.5}
          >
            <Stack direction="row" spacing={1} alignItems="center">
              <Typography fontSize={15.5} fontWeight={700}>
                1. 选择多张图片或电子发票截图
              </Typography>
              {items.length > 0 && (
                <Chip
                  size="small"
                  color="primary"
                  variant="outlined"
                  label={`${items.length} 张图片 · 预计 ${estimatedPages} 页 A4`}
                  sx={{ fontWeight: 600 }}
                />
              )}
            </Stack>
            {items.length > 0 && (
              <Stack direction="row" spacing={1}>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<Icon icon="mdi:plus" fontSize={16} />}
                  onClick={() => inputRef.current?.click()}
                >
                  继续添加
                </Button>
                <Button size="small" color="secondary" onClick={handleClear}>
                  清空列表
                </Button>
              </Stack>
            )}
          </Stack>

          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/*,.png,.jpg,.jpeg,.webp,.bmp,.gif"
            style={{ display: 'none' }}
            onChange={(e) => {
              const picked = Array.from(e.target.files || []);
              if (picked.length > 0) {
                void appendImageFiles(picked);
              }
              e.target.value = '';
            }}
          />

          <Box
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = Array.from(e.dataTransfer.files || []);
              if (dropped.length > 0) {
                void appendImageFiles(dropped);
              }
            }}
            sx={{
              p: items.length > 0 ? 2 : 3.2,
              borderRadius: '14px',
              border: `2px dashed ${
                items.length > 0
                  ? theme.palette.primary.main
                  : isDark
                    ? 'rgba(182, 206, 174, 0.28)'
                    : 'rgba(58, 53, 46, 0.22)'
              }`,
              backgroundColor:
                items.length > 0
                  ? alpha(theme.palette.primary.main, isDark ? 0.1 : 0.05)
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
              icon={
                items.length > 0
                  ? 'mdi:image-plus-outline'
                  : 'mdi:cloud-upload-outline'
              }
              fontSize={items.length > 0 ? 28 : 40}
              color={theme.palette.primary.main}
            />
            <Typography
              fontWeight={700}
              fontSize={items.length > 0 ? 14 : 15}
              mt={0.6}
            >
              {items.length > 0
                ? '点击或拖入更多图片追加到列表末尾'
                : '点击选择多张本地图片，或直接将图片拖放到此处'}
            </Typography>
            <Typography fontSize={12.5} color="text.secondary" mt={0.4}>
              支持 PNG / JPG / WebP / BMP 等常见图片格式 ·
              全程本地离线排版，保障票据隐私
            </Typography>
          </Box>

          {/* 缩略图排序列表 */}
          {items.length > 0 && (
            <Stack spacing={1.2} mt={2}>
              {items.map((item, idx) => (
                <Box
                  key={item.id}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    p: 1.2,
                    borderRadius: '12px',
                    backgroundColor: isDark
                      ? 'rgba(21, 26, 21, 0.45)'
                      : '#FCFBF7',
                    border: isDark
                      ? '1px solid rgba(182, 206, 174, 0.18)'
                      : '1px solid rgba(58, 53, 46, 0.12)'
                  }}
                >
                  <Chip
                    size="small"
                    label={`#${idx + 1}`}
                    sx={{ fontWeight: 700, minWidth: 42 }}
                  />
                  <Box
                    component="img"
                    src={item.previewUrl}
                    alt={item.file.name}
                    sx={{
                      width: 64,
                      height: 48,
                      objectFit: 'contain',
                      borderRadius: '8px',
                      backgroundColor: isDark ? '#1a201a' : '#F2EFE6',
                      border: isDark
                        ? '1px solid rgba(255,255,255,0.08)'
                        : '1px solid rgba(0,0,0,0.06)',
                      flexShrink: 0
                    }}
                  />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography fontWeight={600} fontSize={14} noWrap>
                      {item.file.name}
                    </Typography>
                    <Typography fontSize={12} color="text.secondary">
                      {formatSize(item.file.size)}
                      {item.width > 0 && item.height > 0
                        ? ` · ${item.width} × ${item.height} px`
                        : ''}
                      {` · 第 ${Math.floor(idx / perPageCount) + 1} 页`}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={0.5} flexShrink={0}>
                    <Tooltip title="上移">
                      <span>
                        <IconButton
                          size="small"
                          disabled={idx === 0}
                          onClick={() => handleMove(idx, -1)}
                        >
                          <Icon icon="mdi:arrow-up" fontSize={18} />
                        </IconButton>
                      </span>
                    </Tooltip>
                    <Tooltip title="下移">
                      <span>
                        <IconButton
                          size="small"
                          disabled={idx === items.length - 1}
                          onClick={() => handleMove(idx, 1)}
                        >
                          <Icon icon="mdi:arrow-down" fontSize={18} />
                        </IconButton>
                      </span>
                    </Tooltip>
                    <Tooltip title="移除">
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => handleRemove(idx)}
                      >
                        <Icon icon="mdi:delete-outline" fontSize={18} />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </Box>
              ))}
            </Stack>
          )}
        </CardContent>
      </Card>

      {/* 2. A4 排版参数设置 */}
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Typography fontSize={15.5} fontWeight={700} mb={2}>
            2. A4 排版设置
          </Typography>

          <Stack spacing={2.5} mb={3}>
            {/* 排版模式 */}
            <Box>
              <Typography fontSize={13.5} fontWeight={600} mb={1}>
                每页排版模式
              </Typography>
              <ToggleButtonGroup
                exclusive
                value={layoutMode}
                onChange={(_, val: LayoutMode | null) => {
                  if (val) {
                    setLayoutMode(val);
                    setResultFile(null);
                  }
                }}
                fullWidth
                size="small"
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
                  gap: 1.2,
                  '& .MuiToggleButton-root': {
                    borderRadius: '12px !important',
                    border: `1px solid ${
                      isDark
                        ? 'rgba(182, 206, 174, 0.22)'
                        : 'rgba(58, 53, 46, 0.16)'
                    } !important`,
                    py: 1.3,
                    px: 1.5,
                    textTransform: 'none'
                  }
                }}
              >
                <ToggleButton value="1">
                  <Stack alignItems="center" spacing={0.4}>
                    <Icon icon="mdi:file-outline" fontSize={22} />
                    <Typography fontWeight={700} fontSize={13.5}>
                      每页 1 张居中
                    </Typography>
                    <Typography fontSize={11.5} color="text.secondary">
                      适合合同 / 证件 / A4 扫描件
                    </Typography>
                  </Stack>
                </ToggleButton>
                <ToggleButton value="2">
                  <Stack alignItems="center" spacing={0.4}>
                    <Icon icon="mdi:view-agenda-outline" fontSize={22} />
                    <Typography fontWeight={700} fontSize={13.5}>
                      每页 2 张上下排版
                    </Typography>
                    <Typography fontSize={11.5} color="text.secondary">
                      报销发票打印神器（推荐）
                    </Typography>
                  </Stack>
                </ToggleButton>
                <ToggleButton value="4">
                  <Stack alignItems="center" spacing={0.4}>
                    <Icon icon="mdi:view-grid-outline" fontSize={22} />
                    <Typography fontWeight={700} fontSize={13.5}>
                      每页 4 张网格 (2×2)
                    </Typography>
                    <Typography fontSize={11.5} color="text.secondary">
                      适合行程单 / 小票 / 多图拼页
                    </Typography>
                  </Stack>
                </ToggleButton>
              </ToggleButtonGroup>
            </Box>

            {/* 纸张方向 & 留白边距 */}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3}>
              <Box sx={{ flex: 1 }}>
                <Typography fontSize={13.5} fontWeight={600} mb={1}>
                  A4 纸张方向
                </Typography>
                <ToggleButtonGroup
                  exclusive
                  value={orientation}
                  onChange={(_, val: Orientation | null) => {
                    if (val) {
                      setOrientation(val);
                      setResultFile(null);
                    }
                  }}
                  size="small"
                  fullWidth
                >
                  <ToggleButton value="portrait" sx={{ py: 0.9 }}>
                    <Icon
                      icon="mdi:crop-portrait"
                      fontSize={18}
                      style={{ marginRight: 6 }}
                    />
                    纵向 A4（竖版）
                  </ToggleButton>
                  <ToggleButton value="landscape" sx={{ py: 0.9 }}>
                    <Icon
                      icon="mdi:crop-landscape"
                      fontSize={18}
                      style={{ marginRight: 6 }}
                    />
                    横向 A4（横版）
                  </ToggleButton>
                </ToggleButtonGroup>
              </Box>

              <Box sx={{ flex: 1 }}>
                <Stack direction="row" justifyContent="space-between" mb={0.5}>
                  <Typography fontSize={13.5} fontWeight={600}>
                    页面留白边距
                  </Typography>
                  <Typography fontSize={13} color="primary" fontWeight={700}>
                    {marginPt} pt（约 {(marginPt * 0.353).toFixed(1)} mm）
                  </Typography>
                </Stack>
                <Slider
                  value={marginPt}
                  min={0}
                  max={72}
                  step={4}
                  valueLabelDisplay="auto"
                  onChange={(_, val) => {
                    setMarginPt(val as number);
                    setResultFile(null);
                  }}
                />
              </Box>
            </Stack>
          </Stack>

          <Button
            variant="contained"
            size="large"
            fullWidth
            disabled={loading || items.length === 0}
            onClick={handleGenerate}
            startIcon={
              loading ? (
                <CircularProgress size={18} color="inherit" />
              ) : (
                <Icon icon="mdi:file-pdf-box" fontSize={22} />
              )
            }
            sx={{ py: 1.3, fontSize: 15.5, borderRadius: '12px' }}
          >
            {loading
              ? progressText || '正在生成 A4 PDF...'
              : items.length > 0
                ? `生成 A4 PDF（${items.length} 张图 → ${estimatedPages} 页）`
                : '请先添加至少 1 张图片'}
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

      {/* 3. 结果导出卡片 */}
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
                    合并完成：{resultFile.name}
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
