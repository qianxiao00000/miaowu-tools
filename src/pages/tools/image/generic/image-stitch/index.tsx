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
  IconButton,
  Slider,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import { saveOutputFile, showFileInFolder } from '@utils/desktopBridge';
import { useIncomingFile } from '../../../../../contexts/IncomingFileContext';

type StitchDirection = 'vertical' | 'horizontal';
type AlignScaleMode = 'fitMax' | 'fitMin' | 'original';
type OutputFormat = 'png' | 'jpg';

interface StitchItem {
  id: string;
  file: File;
  url: string;
  img: HTMLImageElement;
  width: number;
  height: number;
}

const MAX_CANVAS_SIDE = 16000;

function loadImageItem(file: File): Promise<StitchItem> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        url,
        img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`图片「${file.name}」读取失败`));
    };
    img.src = url;
  });
}

/**
 * 将多张图片拼接到目标 Canvas，返回最终宽高及是否触发安全上限缩放
 */
function renderStitchedCanvas(
  canvas: HTMLCanvasElement,
  items: StitchItem[],
  direction: StitchDirection,
  alignMode: AlignScaleMode,
  gap: number,
  bgColor: string,
  maxPreviewSide?: number
): { width: number; height: number; scaledDown: boolean } {
  if (items.length === 0) {
    canvas.width = 1;
    canvas.height = 1;
    return { width: 0, height: 0, scaledDown: false };
  }

  // 计算每张图的绘制尺寸
  let targetCross = 0;
  if (direction === 'vertical') {
    const widths = items.map((it) => it.width);
    targetCross =
      alignMode === 'fitMin' ? Math.min(...widths) : Math.max(...widths);
  } else {
    const heights = items.map((it) => it.height);
    targetCross =
      alignMode === 'fitMin' ? Math.min(...heights) : Math.max(...heights);
  }

  const rects = items.map((it) => {
    if (alignMode === 'original') {
      return { w: it.width, h: it.height };
    }
    if (direction === 'vertical') {
      const ratio = targetCross / Math.max(1, it.width);
      return { w: targetCross, h: Math.round(it.height * ratio) };
    } else {
      const ratio = targetCross / Math.max(1, it.height);
      return { w: Math.round(it.width * ratio), h: targetCross };
    }
  });

  const totalGap = gap * Math.max(0, items.length - 1);
  let totalW =
    direction === 'vertical'
      ? Math.max(...rects.map((r) => r.w))
      : rects.reduce((acc, r) => acc + r.w, 0) + totalGap;
  let totalH =
    direction === 'vertical'
      ? rects.reduce((acc, r) => acc + r.h, 0) + totalGap
      : Math.max(...rects.map((r) => r.h));

  // 限制单边不超过上限（预览限制或浏览器 Canvas 安全极限）
  const limit = maxPreviewSide ?? MAX_CANVAS_SIDE;
  let globalScale = 1;
  let scaledDown = false;
  if (totalW > limit || totalH > limit) {
    globalScale = Math.min(limit / totalW, limit / totalH);
    scaledDown = !maxPreviewSide;
  }

  totalW = Math.max(1, Math.round(totalW * globalScale));
  totalH = Math.max(1, Math.round(totalH * globalScale));
  const scaledGap = Math.round(gap * globalScale);

  canvas.width = totalW;
  canvas.height = totalH;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, totalW, totalH);

  let cursor = 0;
  items.forEach((it, idx) => {
    const dw = Math.max(1, Math.round(rects[idx].w * globalScale));
    const dh = Math.max(1, Math.round(rects[idx].h * globalScale));
    if (direction === 'vertical') {
      const x = Math.round((totalW - dw) / 2);
      ctx.drawImage(it.img, x, cursor, dw, dh);
      cursor += dh + scaledGap;
    } else {
      const y = Math.round((totalH - dh) / 2);
      ctx.drawImage(it.img, cursor, y, dw, dh);
      cursor += dw + scaledGap;
    }
  });

  return { width: totalW, height: totalH, scaledDown };
}

export default function ImageStitch() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const inputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const itemsRef = useRef<StitchItem[]>([]);
  const { consumeIncomingFiles } = useIncomingFile();

  const [items, setItems] = useState<StitchItem[]>([]);
  const [direction, setDirection] = useState<StitchDirection>('vertical');
  const [alignMode, setAlignMode] = useState<AlignScaleMode>('fitMax');
  const [gap, setGap] = useState<number>(0);
  const [bgColor, setBgColor] = useState<string>('#FFFFFF');
  const [format, setFormat] = useState<OutputFormat>('png');

  const [outputDims, setOutputDims] = useState<{
    w: number;
    h: number;
    scaledDown: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedPath, setSavedPath] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // 组件卸载时释放所有预览 URL
  useEffect(() => {
    return () => {
      itemsRef.current.forEach((it) => URL.revokeObjectURL(it.url));
    };
  }, []);

  const appendFiles = useCallback(async (files: File[]) => {
    const valid = files.filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) {
      setError('请选择有效的图片文件（支持多选 JPG / PNG / WebP 等）。');
      return;
    }
    setError(null);
    setStatusMsg(null);
    try {
      const loaded = await Promise.all(valid.map(loadImageItem));
      setItems((prev) => [...prev, ...loaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : '部分图片加载失败。');
    }
  }, []);

  // 自动接管拖入的图片队列
  useEffect(() => {
    const incoming = consumeIncomingFiles();
    const imgs = incoming.filter((f) => f.type.startsWith('image/'));
    if (imgs.length > 0) {
      void appendFiles(imgs);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 计算实际输出尺寸并刷新预览画布
  useEffect(() => {
    if (items.length === 0) {
      setOutputDims(null);
      return;
    }

    // 先估算最终实际导出分辨率
    let targetCross = 0;
    if (direction === 'vertical') {
      const ws = items.map((it) => it.width);
      targetCross = alignMode === 'fitMin' ? Math.min(...ws) : Math.max(...ws);
    } else {
      const hs = items.map((it) => it.height);
      targetCross = alignMode === 'fitMin' ? Math.min(...hs) : Math.max(...hs);
    }
    const rects = items.map((it) => {
      if (alignMode === 'original') return { w: it.width, h: it.height };
      if (direction === 'vertical') {
        const r = targetCross / Math.max(1, it.width);
        return { w: targetCross, h: Math.round(it.height * r) };
      }
      const r = targetCross / Math.max(1, it.height);
      return { w: Math.round(it.width * r), h: targetCross };
    });
    const totalGap = gap * Math.max(0, items.length - 1);
    let fullW =
      direction === 'vertical'
        ? Math.max(...rects.map((r) => r.w))
        : rects.reduce((s, r) => s + r.w, 0) + totalGap;
    let fullH =
      direction === 'vertical'
        ? rects.reduce((s, r) => s + r.h, 0) + totalGap
        : Math.max(...rects.map((r) => r.h));

    let scaledDown = false;
    if (fullW > MAX_CANVAS_SIDE || fullH > MAX_CANVAS_SIDE) {
      const sc = Math.min(MAX_CANVAS_SIDE / fullW, MAX_CANVAS_SIDE / fullH);
      fullW = Math.round(fullW * sc);
      fullH = Math.round(fullH * sc);
      scaledDown = true;
    }
    setOutputDims({ w: fullW, h: fullH, scaledDown });

    if (previewCanvasRef.current) {
      renderStitchedCanvas(
        previewCanvasRef.current,
        items,
        direction,
        alignMode,
        gap,
        bgColor,
        2400
      );
    }
  }, [items, direction, alignMode, gap, bgColor]);

  const moveItem = (index: number, delta: -1 | 1) => {
    setItems((prev) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((it) => it.id !== id);
    });
  };

  const clearAll = () => {
    items.forEach((it) => URL.revokeObjectURL(it.url));
    setItems([]);
    setSavedPath('');
    setStatusMsg(null);
  };

  const handleSave = async () => {
    if (items.length === 0) return;
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    setSavedPath('');
    try {
      const fullCanvas = document.createElement('canvas');
      const { width, height } = renderStitchedCanvas(
        fullCanvas,
        items,
        direction,
        alignMode,
        gap,
        bgColor
      );

      const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
      const blob = await new Promise<Blob>((resolve, reject) => {
        fullCanvas.toBlob(
          (b) => {
            if (b) resolve(b);
            else
              reject(
                new Error(
                  '生成拼接长图失败，请减少图片数量或切换为统一最小宽度。'
                )
              );
          },
          mime,
          format === 'jpg' ? 0.92 : undefined
        );
      });

      const dirLabel = direction === 'vertical' ? '竖向长图' : '横向长图';
      const outFile = new File(
        [blob],
        `拼接_${dirLabel}_${items.length}张.${format}`,
        { type: mime }
      );
      const res = await saveOutputFile(outFile);
      if (res.saved) {
        if (res.filePath) setSavedPath(res.filePath);
        setStatusMsg(
          `已保存高清拼接长图（${width} × ${height} px，${(
            outFile.size / 1024
          ).toFixed(1)} KB）。`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '导出拼接图失败。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={2.5} id="tool">
      {/* 1. 多图导入与排序 */}
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            mb={1.5}
            flexWrap="wrap"
            gap={1}
          >
            <Typography fontSize={15.5} fontWeight={700}>
              1. 添加并排序需要拼接的图片（已添加 {items.length} 张）
            </Typography>
            {items.length > 0 && (
              <Stack direction="row" spacing={1}>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => inputRef.current?.click()}
                  startIcon={<Icon icon="mdi:plus" />}
                >
                  继续添加
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={items.length < 2}
                  onClick={() => setItems((prev) => [...prev].reverse())}
                  startIcon={<Icon icon="mdi:swap-vertical" />}
                >
                  反序排列
                </Button>
                <Button size="small" color="error" onClick={clearAll}>
                  清空全部
                </Button>
              </Stack>
            )}
          </Stack>

          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const picked = Array.from(e.target.files || []);
              if (picked.length > 0) void appendFiles(picked);
              e.target.value = '';
            }}
          />

          <Box
            onClick={() => items.length === 0 && inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = Array.from(e.dataTransfer.files || []);
              if (dropped.length > 0) void appendFiles(dropped);
            }}
            sx={{
              p: items.length === 0 ? 4 : 2,
              borderRadius: '14px',
              border: `2px dashed ${
                items.length > 0
                  ? alpha(theme.palette.primary.main, 0.5)
                  : isDark
                    ? 'rgba(182, 206, 174, 0.28)'
                    : 'rgba(58, 53, 46, 0.22)'
              }`,
              backgroundColor: isDark ? 'rgba(21, 26, 21, 0.45)' : '#FAF7EE',
              cursor: items.length === 0 ? 'pointer' : 'default'
            }}
          >
            {items.length === 0 ? (
              <Box textAlign="center">
                <Icon
                  icon="mdi:view-day-outline"
                  fontSize={44}
                  color={theme.palette.primary.main}
                />
                <Typography fontWeight={700} fontSize={15.5} mt={1}>
                  点击选择多张截图/图片，或一次性拖放到此处
                </Typography>
                <Typography fontSize={13} color="text.secondary" mt={0.5}>
                  支持聊天记录长图、网页截屏、对比拼图无缝合并，自动等比对齐无黑边
                </Typography>
              </Box>
            ) : (
              <Stack spacing={1.2}>
                {items.map((item, idx) => (
                  <Stack
                    key={item.id}
                    direction="row"
                    alignItems="center"
                    spacing={1.5}
                    sx={{
                      p: 1.2,
                      borderRadius: '10px',
                      backgroundColor: 'background.paper',
                      border: isDark
                        ? '1px solid rgba(255,255,255,0.1)'
                        : '1px solid rgba(58,53,46,0.12)'
                    }}
                  >
                    <Chip
                      size="small"
                      label={`#${idx + 1}`}
                      color="primary"
                      sx={{ fontWeight: 700, minWidth: 38 }}
                    />
                    <Box
                      component="img"
                      src={item.url}
                      alt={item.file.name}
                      sx={{
                        width: 52,
                        height: 52,
                        objectFit: 'cover',
                        borderRadius: '6px',
                        border: '1px solid rgba(0,0,0,0.08)'
                      }}
                    />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography fontSize={13.5} fontWeight={700} noWrap>
                        {item.file.name}
                      </Typography>
                      <Typography fontSize={12} color="text.secondary">
                        {item.width} × {item.height} px ·{' '}
                        {(item.file.size / 1024).toFixed(1)} KB
                      </Typography>
                    </Box>

                    <Stack direction="row" spacing={0.5}>
                      <Tooltip title="上移">
                        <span>
                          <IconButton
                            size="small"
                            disabled={idx === 0}
                            onClick={() => moveItem(idx, -1)}
                          >
                            <Icon icon="mdi:arrow-up" />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="下移">
                        <span>
                          <IconButton
                            size="small"
                            disabled={idx === items.length - 1}
                            onClick={() => moveItem(idx, 1)}
                          >
                            <Icon icon="mdi:arrow-down" />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="删除">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => removeItem(item.id)}
                        >
                          <Icon icon="mdi:delete-outline" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Stack>
                ))}
              </Stack>
            )}
          </Box>
        </CardContent>
      </Card>

      {items.length > 0 && (
        <>
          {/* 2. 拼接参数配置 */}
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Typography fontSize={15.5} fontWeight={700} mb={2}>
                2. 拼接参数设置
              </Typography>

              <Grid container spacing={2.5} alignItems="center">
                <Grid item xs={12} sm={6} md={3}>
                  <Typography fontSize={13} fontWeight={700} mb={1}>
                    拼接方向
                  </Typography>
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    fullWidth
                    value={direction}
                    onChange={(_, v: StitchDirection | null) => {
                      if (v) setDirection(v);
                    }}
                  >
                    <ToggleButton value="vertical">竖向长图</ToggleButton>
                    <ToggleButton value="horizontal">横向长图</ToggleButton>
                  </ToggleButtonGroup>
                </Grid>

                <Grid item xs={12} sm={6} md={4}>
                  <Typography fontSize={13} fontWeight={700} mb={1}>
                    对齐缩放方式
                  </Typography>
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    fullWidth
                    value={alignMode}
                    onChange={(_, v: AlignScaleMode | null) => {
                      if (v) setAlignMode(v);
                    }}
                  >
                    <ToggleButton value="fitMax">
                      统一最大{direction === 'vertical' ? '宽' : '高'}
                    </ToggleButton>
                    <ToggleButton value="fitMin">
                      统一最小{direction === 'vertical' ? '宽' : '高'}
                    </ToggleButton>
                    <ToggleButton value="original">原尺寸居中</ToggleButton>
                  </ToggleButtonGroup>
                </Grid>

                <Grid item xs={12} sm={6} md={2.5}>
                  <Typography fontSize={13} fontWeight={700} mb={1}>
                    输出格式
                  </Typography>
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    fullWidth
                    value={format}
                    onChange={(_, v: OutputFormat | null) => {
                      if (v) setFormat(v);
                    }}
                  >
                    <ToggleButton value="png">PNG 无损</ToggleButton>
                    <ToggleButton value="jpg">JPG 轻量</ToggleButton>
                  </ToggleButtonGroup>
                </Grid>

                <Grid item xs={12} sm={6} md={2.5}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography fontSize={13} fontWeight={700}>
                      图片间距
                    </Typography>
                    <Typography fontSize={13} color="primary" fontWeight={700}>
                      {gap} px
                    </Typography>
                  </Stack>
                  <Slider
                    size="small"
                    value={gap}
                    min={0}
                    max={40}
                    onChange={(_, v) => setGap(v as number)}
                  />
                </Grid>
              </Grid>

              {(gap > 0 || alignMode === 'original') && (
                <Stack
                  direction="row"
                  spacing={1}
                  alignItems="center"
                  mt={1.5}
                  flexWrap="wrap"
                >
                  <Typography fontSize={12.5} color="text.secondary">
                    留白/间距背景色：
                  </Typography>
                  {[
                    { label: '纯白', value: '#FFFFFF' },
                    { label: '浅灰', value: '#F3F4F6' },
                    { label: '纯黑', value: '#111827' }
                  ].map((c) => (
                    <Chip
                      key={c.value}
                      size="small"
                      label={c.label}
                      color={bgColor === c.value ? 'primary' : 'default'}
                      variant={bgColor === c.value ? 'filled' : 'outlined'}
                      onClick={() => setBgColor(c.value)}
                    />
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>

          {/* 3. 实时预览与保存 */}
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                justifyContent="space-between"
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                spacing={1}
                mb={2}
              >
                <Typography fontSize={15.5} fontWeight={700}>
                  3. 实时拼接预览与导出
                </Typography>
                {outputDims && (
                  <Stack direction="row" spacing={1}>
                    <Chip
                      size="small"
                      color="primary"
                      variant="outlined"
                      label={`导出分辨率：${outputDims.w} × ${outputDims.h} px`}
                      sx={{ fontWeight: 700 }}
                    />
                  </Stack>
                )}
              </Stack>

              {outputDims?.scaledDown && (
                <Alert severity="info" sx={{ mb: 2, borderRadius: '10px' }}>
                  拼接总长度已超过单画布安全上限（{MAX_CANVAS_SIDE}{' '}
                  px），已自动等比缩放以确保高清无空白导出。
                </Alert>
              )}

              <Box
                sx={{
                  p: 2,
                  borderRadius: '12px',
                  border: isDark
                    ? '1px solid rgba(255,255,255,0.12)'
                    : '1px solid rgba(58,53,46,0.14)',
                  backgroundColor: isDark ? '#111511' : '#F4F1E8',
                  maxHeight: 540,
                  overflow: 'auto',
                  display: 'flex',
                  justifyContent:
                    direction === 'horizontal' ? 'flex-start' : 'center',
                  alignItems: 'flex-start',
                  mb: 2.5
                }}
              >
                <Box
                  component="canvas"
                  ref={previewCanvasRef}
                  sx={{
                    maxWidth: direction === 'vertical' ? '100%' : 'none',
                    maxHeight: direction === 'horizontal' ? 460 : 'none',
                    width: 'auto',
                    height: 'auto',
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
                  {saving
                    ? '正在生成高清长图...'
                    : `保存高清长图 (.${format.toUpperCase()})`}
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
