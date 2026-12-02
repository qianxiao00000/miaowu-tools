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
  IconButton,
  LinearProgress,
  Stack,
  Tooltip,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import { degrees, PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min?url';
import { saveOutputFile, showFileInFolder } from '@utils/desktopBridge';
import { useIncomingFile } from '../../../../contexts/IncomingFileContext';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface PageCardItem {
  id: string;
  originalIndex: number;
  originalPageNum: number;
  thumbnail: string;
  addedRotation: number;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

export default function PdfPageOrganizer() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const inputRef = useRef<HTMLInputElement>(null);
  const parseTokenRef = useRef<number>(0);
  const { consumeIncomingFiles } = useIncomingFile();

  const [file, setFile] = useState<File | null>(null);
  const [initialPages, setInitialPages] = useState<PageCardItem[]>([]);
  const [pages, setPages] = useState<PageCardItem[]>([]);

  const [parsing, setParsing] = useState(false);
  const [parseProgress, setParseProgress] = useState<string>('');
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [savedPath, setSavedPath] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const loadAndRenderPdf = useCallback(async (picked: File) => {
    if (!isPdfFile(picked)) {
      setError('请选择有效的 PDF 文件（.pdf）。');
      return;
    }

    const token = ++parseTokenRef.current;
    setFile(picked);
    setInitialPages([]);
    setPages([]);
    setResultFile(null);
    setSavedPath('');
    setError(null);
    setInfoNote(null);
    setParsing(true);
    setParseProgress('正在解析 PDF 文档...');

    try {
      const arrayBuffer = await picked.arrayBuffer();
      const dataCopy = new Uint8Array(arrayBuffer.slice(0));
      const loadingTask = pdfjsLib.getDocument({ data: dataCopy });
      const pdf = await loadingTask.promise;

      const rendered: PageCardItem[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        if (parseTokenRef.current !== token) {
          await pdf.destroy();
          return;
        }

        setParseProgress(`正在渲染页面缩略图 (${i} / ${pdf.numPages})...`);
        const page = await pdf.getPage(i);
        const baseViewport = page.getViewport({ scale: 1 });
        // 目标缩略图宽度约 320px，兼顾清晰度与多页渲染速度
        const targetScale = Math.min(
          1.5,
          Math.max(0.4, 320 / baseViewport.width)
        );
        const viewport = page.getViewport({ scale: targetScale });

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('浏览器 Canvas 初始化失败');
        }
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));

        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
        const thumbnail = canvas.toDataURL('image/jpeg', 0.85);

        rendered.push({
          id: `page-${i}-${token}`,
          originalIndex: i - 1,
          originalPageNum: i,
          thumbnail,
          addedRotation: 0
        });
      }

      await pdf.destroy();

      if (parseTokenRef.current !== token) return;
      setInitialPages(rendered);
      setPages(rendered);
    } catch (err) {
      if (parseTokenRef.current !== token) return;
      setError(
        err instanceof Error
          ? `PDF 解析失败：${err.message}`
          : '无法解析该 PDF 文件，请检查文件是否加密或损坏。'
      );
    } finally {
      if (parseTokenRef.current === token) {
        setParsing(false);
        setParseProgress('');
      }
    }
  }, []);

  useEffect(() => {
    const incoming = consumeIncomingFiles();
    const pdf = incoming.find(isPdfFile);
    if (pdf) {
      void loadAndRenderPdf(pdf);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const markModified = () => {
    setResultFile(null);
    setSavedPath('');
    setInfoNote(null);
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
    markModified();
  };

  const handleRotate = (index: number) => {
    setPages((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? { ...item, addedRotation: (item.addedRotation + 90) % 360 }
          : item
      )
    );
    markModified();
  };

  const handleRotateAll = () => {
    setPages((prev) =>
      prev.map((item) => ({
        ...item,
        addedRotation: (item.addedRotation + 90) % 360
      }))
    );
    markModified();
  };

  const handleDelete = (index: number) => {
    setPages((prev) => prev.filter((_, idx) => idx !== index));
    markModified();
  };

  const handleRestoreAll = () => {
    setPages(initialPages.map((p) => ({ ...p, addedRotation: 0 })));
    markModified();
  };

  const handleExport = async () => {
    if (!file || pages.length === 0) return;

    setExporting(true);
    setError(null);
    setInfoNote(null);
    setResultFile(null);
    setSavedPath('');

    try {
      const srcBytes = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(srcBytes);
      const outDoc = await PDFDocument.create();

      const indices = pages.map((p) => p.originalIndex);
      const copiedPages = await outDoc.copyPages(srcDoc, indices);

      copiedPages.forEach((copiedPage, idx) => {
        const added = pages[idx].addedRotation;
        if (added !== 0) {
          const currentAngle = copiedPage.getRotation().angle;
          copiedPage.setRotation(degrees((currentAngle + added) % 360));
        }
        outDoc.addPage(copiedPage);
      });

      const outBytes = await outDoc.save();
      const baseName = file.name.replace(/\.pdf$/i, '');
      const outFile = new File(
        [new Uint8Array(outBytes)],
        `${baseName}-已整理.pdf`,
        {
          type: 'application/pdf'
        }
      );

      setResultFile(outFile);
      const deletedCount = initialPages.length - pages.length;
      setInfoNote(
        `已按最新页面顺序与旋转角度导出 PDF，共保留 ${pages.length} 页${
          deletedCount > 0 ? `（已删除 ${deletedCount} 页）` : ''
        }。`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '导出整理后的 PDF 失败，请检查原文件是否受写保护。'
      );
    } finally {
      setExporting(false);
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

  const deletedCount = Math.max(0, initialPages.length - pages.length);

  return (
    <Stack spacing={2.5} id="tool">
      {/* 1. 上传 PDF */}
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            mb={1.5}
          >
            <Typography fontSize={15.5} fontWeight={700}>
              1. 选择要整理的 PDF 文件
            </Typography>
            {file && (
              <Button
                size="small"
                color="secondary"
                onClick={() => {
                  parseTokenRef.current++;
                  setFile(null);
                  setInitialPages([]);
                  setPages([]);
                  setParsing(false);
                  setParseProgress('');
                  setResultFile(null);
                  setSavedPath('');
                  setError(null);
                  setInfoNote(null);
                }}
              >
                清空重选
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
              if (picked) void loadAndRenderPdf(picked);
              e.target.value = '';
            }}
          />

          <Box
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) void loadAndRenderPdf(dropped);
            }}
            sx={{
              p: file ? 2 : 3.2,
              borderRadius: '14px',
              border: `2px dashed ${
                file
                  ? theme.palette.primary.main
                  : isDark
                    ? 'rgba(182, 206, 174, 0.28)'
                    : 'rgba(58, 53, 46, 0.22)'
              }`,
              backgroundColor: file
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
              icon={file ? 'mdi:file-pdf-box' : 'mdi:cloud-upload-outline'}
              fontSize={file ? 28 : 40}
              color={theme.palette.primary.main}
            />
            {file ? (
              <Stack
                direction="row"
                spacing={1}
                alignItems="center"
                justifyContent="center"
                mt={0.8}
                flexWrap="wrap"
                useFlexGap
              >
                <Chip
                  label={`${file.name} (${formatSize(file.size)})`}
                  color="primary"
                  variant="outlined"
                  sx={{ fontWeight: 600 }}
                />
                <Typography fontSize={12.5} color="text.secondary">
                  点击可更换 PDF 文件
                </Typography>
              </Stack>
            ) : (
              <>
                <Typography fontWeight={700} fontSize={15} mt={1}>
                  点击选择本地 PDF，或直接将文件拖放到此处
                </Typography>
                <Typography fontSize={13} color="text.secondary" mt={0.5}>
                  可视化预览每一页缩略图，轻松删除空白页、旋转方向或调换页码顺序
                </Typography>
              </>
            )}
          </Box>

          {parsing && (
            <Box mt={2}>
              <Stack direction="row" spacing={1} alignItems="center" mb={0.8}>
                <CircularProgress size={16} />
                <Typography fontSize={13} color="text.secondary">
                  {parseProgress || '正在加载页面缩略图...'}
                </Typography>
              </Stack>
              <LinearProgress sx={{ borderRadius: 999, height: 6 }} />
            </Box>
          )}
        </CardContent>
      </Card>

      {/* 2. 页面缩略图网格编辑区 */}
      {initialPages.length > 0 && !parsing && (
        <Card>
          <CardContent sx={{ p: 3 }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ xs: 'flex-start', sm: 'center' }}
              spacing={1.5}
              mb={2}
            >
              <Stack
                direction="row"
                spacing={1}
                alignItems="center"
                flexWrap="wrap"
                useFlexGap
              >
                <Typography fontSize={15.5} fontWeight={700}>
                  2. 调整页面顺序、旋转与删页
                </Typography>
                <Chip
                  size="small"
                  color="primary"
                  variant="outlined"
                  label={`当前保留 ${pages.length} / ${initialPages.length} 页`}
                  sx={{ fontWeight: 600 }}
                />
                {deletedCount > 0 && (
                  <Chip
                    size="small"
                    color="warning"
                    variant="outlined"
                    label={`已删除 ${deletedCount} 页`}
                    sx={{ fontWeight: 600 }}
                  />
                )}
              </Stack>

              <Stack direction="row" spacing={1}>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={pages.length === 0}
                  startIcon={<Icon icon="mdi:rotate-right" fontSize={16} />}
                  onClick={handleRotateAll}
                >
                  全部旋转 90°
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="secondary"
                  startIcon={<Icon icon="mdi:restore" fontSize={16} />}
                  onClick={handleRestoreAll}
                >
                  恢复全部页面
                </Button>
              </Stack>
            </Stack>

            {pages.length === 0 ? (
              <Alert
                severity="warning"
                sx={{ borderRadius: '12px', mb: 2.5 }}
                action={
                  <Button
                    color="inherit"
                    size="small"
                    onClick={handleRestoreAll}
                  >
                    恢复全部页面
                  </Button>
                }
              >
                当前所有页面均已删除，至少需保留 1 页才能导出 PDF。
              </Alert>
            ) : (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: 'repeat(2, 1fr)',
                    sm: 'repeat(3, 1fr)',
                    md: 'repeat(4, 1fr)'
                  },
                  gap: 2,
                  mb: 3
                }}
              >
                {pages.map((pageItem, idx) => {
                  const isSideways =
                    pageItem.addedRotation === 90 ||
                    pageItem.addedRotation === 270;
                  return (
                    <Box
                      key={pageItem.id}
                      sx={{
                        display: 'flex',
                        flexDirection: 'column',
                        borderRadius: '14px',
                        overflow: 'hidden',
                        backgroundColor: isDark
                          ? 'rgba(21, 26, 21, 0.55)'
                          : '#FCFBF7',
                        border: isDark
                          ? '1px solid rgba(182, 206, 174, 0.18)'
                          : '1px solid rgba(58, 53, 46, 0.12)',
                        transition: 'border-color 0.2s ease',
                        '&:hover': {
                          borderColor: theme.palette.primary.main
                        }
                      }}
                    >
                      {/* 页码头部 */}
                      <Stack
                        direction="row"
                        justifyContent="space-between"
                        alignItems="center"
                        px={1.2}
                        py={0.8}
                        sx={{
                          borderBottom: isDark
                            ? '1px solid rgba(255,255,255,0.06)'
                            : '1px solid rgba(0,0,0,0.06)'
                        }}
                      >
                        <Typography fontWeight={700} fontSize={13}>
                          第 {idx + 1} 页
                        </Typography>
                        <Typography fontSize={11.5} color="text.secondary">
                          {pageItem.originalPageNum !== idx + 1
                            ? `原 P${pageItem.originalPageNum}`
                            : ''}
                          {pageItem.addedRotation > 0
                            ? `${
                                pageItem.originalPageNum !== idx + 1
                                  ? ' · '
                                  : ''
                              }+${pageItem.addedRotation}°`
                            : ''}
                        </Typography>
                      </Stack>

                      {/* 缩略图区域 */}
                      <Box
                        sx={{
                          height: 196,
                          p: 1.2,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                          backgroundColor: isDark ? '#151A15' : '#F3EFE4'
                        }}
                      >
                        <Box
                          component="img"
                          src={pageItem.thumbnail}
                          alt={`第 ${pageItem.originalPageNum} 页`}
                          sx={{
                            maxWidth: isSideways ? '145px' : '100%',
                            maxHeight: isSideways ? '145px' : '100%',
                            objectFit: 'contain',
                            borderRadius: '4px',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.14)',
                            transform: `rotate(${pageItem.addedRotation}deg)`,
                            transition: 'transform 0.2s ease'
                          }}
                        />
                      </Box>

                      {/* 操作按钮栏 */}
                      <Stack
                        direction="row"
                        justifyContent="space-around"
                        alignItems="center"
                        py={0.6}
                        px={0.5}
                        sx={{
                          borderTop: isDark
                            ? '1px solid rgba(255,255,255,0.06)'
                            : '1px solid rgba(0,0,0,0.06)'
                        }}
                      >
                        <Tooltip title="左移一页">
                          <span>
                            <IconButton
                              size="small"
                              disabled={idx === 0}
                              onClick={() => handleMove(idx, -1)}
                            >
                              <Icon icon="mdi:arrow-left" fontSize={17} />
                            </IconButton>
                          </span>
                        </Tooltip>
                        <Tooltip title="右移一页">
                          <span>
                            <IconButton
                              size="small"
                              disabled={idx === pages.length - 1}
                              onClick={() => handleMove(idx, 1)}
                            >
                              <Icon icon="mdi:arrow-right" fontSize={17} />
                            </IconButton>
                          </span>
                        </Tooltip>
                        <Tooltip title="顺时针旋转 90°">
                          <IconButton
                            size="small"
                            color="primary"
                            onClick={() => handleRotate(idx)}
                          >
                            <Icon icon="mdi:rotate-right" fontSize={17} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="删除此页">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleDelete(idx)}
                          >
                            <Icon icon="mdi:delete-outline" fontSize={17} />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </Box>
                  );
                })}
              </Box>
            )}

            <Button
              variant="contained"
              size="large"
              fullWidth
              disabled={exporting || pages.length === 0}
              onClick={handleExport}
              startIcon={
                exporting ? (
                  <CircularProgress size={18} color="inherit" />
                ) : (
                  <Icon icon="mdi:file-export-outline" fontSize={22} />
                )
              }
              sx={{ py: 1.3, fontSize: 15.5, borderRadius: '12px' }}
            >
              {exporting
                ? '正在导出整理后的 PDF...'
                : `导出整理后的 PDF（共 ${pages.length} 页）`}
            </Button>

            {exporting && (
              <LinearProgress sx={{ mt: 1.5, borderRadius: 999, height: 6 }} />
            )}
          </CardContent>
        </Card>
      )}

      {error && (
        <Alert severity="error" sx={{ borderRadius: '12px' }}>
          {error}
        </Alert>
      )}
      {infoNote && !error && (
        <Alert severity="success" sx={{ borderRadius: '12px' }}>
          {infoNote}
        </Alert>
      )}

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
                    整理完成：{resultFile.name}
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
