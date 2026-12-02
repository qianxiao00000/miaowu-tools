import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  Stack,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { tools } from '@tools/index';
import { DefinedTool } from '@tools/defineTool';
import { validNamespaces } from '../i18n';
import { useIncomingFile } from '../contexts/IncomingFileContext';

type DetectedCategory = {
  label: string;
  icon: string;
  priorityPaths?: string[];
  toolTypes: string[];
};

function detectFileCategory(files: File[]): DetectedCategory {
  const file = files[0];
  const name = file.name.toLowerCase();
  const ext = name.includes('.') ? name.split('.').pop() || '' : '';
  const mime = (file.type || '').toLowerCase();

  if (ext === 'pptx' || ext === 'ppt') {
    return {
      label: 'PPT 演示文稿',
      icon: 'mdi:file-powerpoint-box',
      priorityPaths: ['converters/ppt-to-pdf'],
      toolTypes: ['converters', 'pdf']
    };
  }
  if (ext === 'docx' || ext === 'doc' || mime.includes('wordprocessingml')) {
    return {
      label: files.length > 1 ? `${files.length} 份 Word 文档` : 'Word 文档',
      icon: 'mdi:file-word-box',
      priorityPaths: [
        'converters/word-to-pdf',
        'converters/word-to-markdown',
        'time/batch-rename'
      ],
      toolTypes: ['converters', 'pdf']
    };
  }
  if (['xlsx', 'xls', 'ods'].includes(ext) || mime.includes('spreadsheet')) {
    return {
      label: 'Excel 表格',
      icon: 'mdi:file-excel-box',
      priorityPaths: ['converters/excel-converter', 'converters/data-to-excel'],
      toolTypes: ['converters', 'json']
    };
  }
  if (['srt', 'vtt', 'ass', 'ssa'].includes(ext)) {
    return {
      label: '字幕文件',
      icon: 'mdi:subtitles-outline',
      priorityPaths: ['converters/subtitle-converter', 'string/clean-text'],
      toolTypes: ['converters', 'string']
    };
  }
  if (ext === 'md' || ext === 'markdown' || mime === 'text/markdown') {
    return {
      label: 'Markdown 文档',
      icon: 'mdi:language-markdown-outline',
      priorityPaths: ['converters/markdown-to-doc', 'converters/text-to-doc'],
      toolTypes: ['converters', 'string']
    };
  }
  if (ext === 'html' || ext === 'htm' || mime === 'text/html') {
    return {
      label: 'HTML 网页',
      icon: 'mdi:language-html5',
      priorityPaths: ['converters/html-converter', 'converters/markdown-to-doc'],
      toolTypes: ['converters', 'string']
    };
  }
  if (ext === 'pdf' || mime === 'application/pdf') {
    return {
      label: files.length > 1 ? `${files.length} 份 PDF 文档` : 'PDF 文档',
      icon: 'mdi:file-pdf-box',
      priorityPaths: [
        'converters/pdf-to-word',
        'pdf/pdf-watermark',
        'pdf/pdf-page-organizer',
        'pdf/merge-pdf',
        'pdf/compress-pdf'
      ],
      toolTypes: ['pdf', 'converters']
    };
  }
  if (
    ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'svg', 'ico', 'avif', 'gif'].includes(
      ext
    ) ||
    mime.startsWith('image/')
  ) {
    return {
      label: files.length > 1 ? `${files.length} 张图片` : '图片文件',
      icon: 'mdi:image-outline',
      priorityPaths: [
        'image-generic/doc-scanner',
        'image-generic/privacy-mosaic',
        'image-generic/id-photo-helper',
        'image-generic/image-stitch',
        'image-generic/image-converter',
        'pdf/images-to-a4-pdf'
      ],
      toolTypes: ['image-generic', 'pdf']
    };
  }
  if (
    ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v', 'flv'].includes(ext) ||
    mime.startsWith('video/')
  ) {
    return {
      label: '视频文件',
      icon: 'mdi:video-outline',
      toolTypes: ['video', 'converters']
    };
  }
  if (
    ['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a', 'wma'].includes(ext) ||
    mime.startsWith('audio/')
  ) {
    return {
      label: '音频文件',
      icon: 'mdi:music-box-outline',
      priorityPaths: ['converters/audio-converter'],
      toolTypes: ['video', 'converters']
    };
  }
  if (ext === 'json' || mime.includes('json')) {
    return {
      label: 'JSON 数据',
      icon: 'mdi:code-json',
      priorityPaths: ['converters/data-to-excel', 'json/prettify'],
      toolTypes: ['json', 'converters']
    };
  }
  if (ext === 'csv' || mime.includes('csv')) {
    return {
      label: 'CSV 表格',
      icon: 'mdi:file-delimited-outline',
      priorityPaths: ['converters/data-to-excel'],
      toolTypes: ['json', 'converters']
    };
  }
  return {
    label: ext ? `${ext.toUpperCase()} 文件` : '文本/通用文件',
    icon: 'mdi:file-document-outline',
    priorityPaths: [
      'converters/text-to-doc',
      'string/clean-text',
      'time/batch-rename'
    ],
    toolTypes: ['converters', 'string', 'time']
  };
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function FileDropOverlay() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation(validNamespaces);
  const { setIncomingFiles, setIncomingText } = useIncomingFile();

  const [dragging, setDragging] = useState(false);
  const [droppedFiles, setDroppedFiles] = useState<File[]>([]);
  const [pastedText, setPastedText] = useState<string | null>(null);
  const dragCounterRef = useRef(0);

  const enabledOnCurrentPage =
    location.pathname === '/' ||
    location.pathname === '/favorites' ||
    location.pathname.startsWith('/categories/');

  useEffect(() => {
    const onManualPick = (e: Event) => {
      const files = (e as CustomEvent<File[]>).detail;
      if (Array.isArray(files) && files.length > 0) {
        setPastedText(null);
        setDroppedFiles(files);
      }
    };
    window.addEventListener('miaowu-files-selected', onManualPick);
    return () =>
      window.removeEventListener('miaowu-files-selected', onManualPick);
  }, []);

  useEffect(() => {
    if (!enabledOnCurrentPage) {
      setDragging(false);
      dragCounterRef.current = 0;
      return;
    }

    const hasFiles = (e: DragEvent) =>
      Boolean(
        e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')
      );

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragCounterRef.current += 1;
      setDragging(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) {
        setDragging(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragCounterRef.current = 0;
      setDragging(false);
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length > 0) {
        setPastedText(null);
        setDroppedFiles(files);
      }
    };

    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find((item) => item.type.startsWith('image/'));
      if (imgItem) {
        const blob = imgItem.getAsFile();
        if (blob) {
          e.preventDefault();
          const ext = blob.type.split('/')[1] || 'png';
          const clipFile = new File([blob], `剪贴板截图.${ext}`, {
            type: blob.type
          });
          setPastedText(null);
          setDroppedFiles([clipFile]);
          return;
        }
      }

      const text = e.clipboardData?.getData('text/plain')?.trim();
      if (text && text.length >= 6) {
        e.preventDefault();
        setDroppedFiles([]);
        setPastedText(text);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('paste', onPaste);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('paste', onPaste);
    };
  }, [enabledOnCurrentPage]);

  const detected = useMemo<DetectedCategory | null>(() => {
    if (droppedFiles.length > 0) return detectFileCategory(droppedFiles);
    if (pastedText) {
      const looksLikeJson =
        (pastedText.startsWith('{') && pastedText.endsWith('}')) ||
        (pastedText.startsWith('[') && pastedText.endsWith(']'));
      return {
        label: looksLikeJson ? 'JSON 文本' : '纯文本',
        icon: 'mdi:clipboard-text-outline',
        priorityPaths: looksLikeJson
          ? ['json/prettify', 'converters/data-to-excel', 'string/clean-text']
          : [
              'string/clean-text',
              'converters/text-to-doc',
              'converters/markdown-to-doc',
              'string/statistic'
            ],
        toolTypes: ['string', 'converters', 'json']
      };
    }
    return null;
  }, [droppedFiles, pastedText]);

  const recommendedTools = useMemo<DefinedTool[]>(() => {
    if (!detected) return [];
    const seen = new Set<string>();
    const result: DefinedTool[] = [];

    const pushTool = (tool?: DefinedTool) => {
      if (!tool || seen.has(tool.path)) return;
      seen.add(tool.path);
      result.push(tool);
    };

    for (const p of detected.priorityPaths || []) {
      pushTool(tools.find((item) => item.path === p));
    }
    for (const type of detected.toolTypes) {
      for (const item of tools.filter((tool) => tool.type === type)) {
        if (result.length >= 8) break;
        pushTool(item);
      }
    }
    return result.slice(0, 8);
  }, [detected]);

  const handleOpenTool = (toolPath: string) => {
    if (droppedFiles.length > 0) {
      setIncomingFiles(droppedFiles);
    } else if (pastedText) {
      setIncomingText(pastedText);
    }
    setDroppedFiles([]);
    setPastedText(null);
    navigate('/' + toolPath);
  };

  const closeModal = () => {
    setDroppedFiles([]);
    setPastedText(null);
  };

  return (
    <>
      {dragging && (
        <Box
          sx={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: isDark
              ? 'rgba(21, 25, 21, 0.85)'
              : 'rgba(250, 248, 242, 0.88)',
            backdropFilter: 'blur(6px)',
            pointerEvents: 'none',
            p: 3
          }}
        >
          <Box
            sx={{
              maxWidth: 440,
              width: '100%',
              p: 4.5,
              borderRadius: '12px',
              border: `1.5px dashed ${theme.palette.primary.main}`,
              backgroundColor: 'background.paper',
              textAlign: 'center'
            }}
          >
            <Icon
              icon="mdi:tray-arrow-down"
              fontSize={36}
              color={theme.palette.primary.main}
            />
            <Typography fontSize={16} fontWeight={700} mt={1}>
              松开即可匹配工具
            </Typography>
            <Typography fontSize={13} color="text.secondary" mt={0.5}>
              选中工具后文件会自动载入，无需重新选择
            </Typography>
          </Box>
        </Box>
      )}

      <Dialog
        open={Boolean(detected)}
        onClose={closeModal}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: '12px',
            border: '1px solid',
            borderColor: 'divider',
            backgroundColor: 'background.paper',
            boxShadow: isDark
              ? '0 20px 50px rgba(0,0,0,0.5)'
              : '0 20px 50px rgba(36,34,32,0.12)'
          }
        }}
      >
        {detected && (
          <>
            <DialogTitle sx={{ pb: 1 }}>
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                spacing={2}
              >
                <Stack direction="row" spacing={1.2} alignItems="center">
                  <Icon
                    icon={detected.icon}
                    fontSize={22}
                    color={theme.palette.primary.main}
                  />
                  <Typography fontSize={16} fontWeight={800}>
                    选择要使用的工具
                  </Typography>
                  <Chip
                    label={detected.label}
                    size="small"
                    sx={{ fontSize: 11.5, height: 21, fontWeight: 600 }}
                  />
                </Stack>
                <IconButton size="small" onClick={closeModal} aria-label="关闭">
                  <Icon icon="mdi:close" fontSize={18} />
                </IconButton>
              </Stack>
              <Typography fontSize={12} color="text.secondary" mt={0.4}>
                {droppedFiles.length > 0
                  ? droppedFiles.length === 1
                    ? `${droppedFiles[0].name}（${formatFileSize(droppedFiles[0].size)}）`
                    : `${droppedFiles[0].name} 等共 ${droppedFiles.length} 个文件`
                  : `共 ${pastedText?.length || 0} 个字符`}
              </Typography>
            </DialogTitle>

            <DialogContent sx={{ pt: 1.5, pb: 2.5 }}>
              <Grid container spacing={1}>
                {recommendedTools.map((tool) => (
                  <Grid item xs={12} sm={6} key={tool.path}>
                    <Box
                      onClick={() => handleOpenTool(tool.path)}
                      sx={{
                        p: 1.5,
                        borderRadius: '10px',
                        border: '1px solid',
                        borderColor: 'divider',
                        cursor: 'pointer',
                        transition: 'border-color 0.16s ease',
                        '&:hover': {
                          borderColor: 'primary.main'
                        }
                      }}
                    >
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Icon
                          icon={tool.icon}
                          fontSize={18}
                          color={theme.palette.primary.main}
                        />
                        <Typography fontSize={13.5} fontWeight={700} noWrap>
                          {/*@ts-ignore*/}
                          {t(tool.name)}
                        </Typography>
                      </Stack>
                      <Typography
                        fontSize={12}
                        color="text.secondary"
                        noWrap
                        mt={0.4}
                      >
                        {/*@ts-ignore*/}
                        {t(tool.shortDescription)}
                      </Typography>
                    </Box>
                  </Grid>
                ))}
              </Grid>
            </DialogContent>
          </>
        )}
      </Dialog>
    </>
  );
}
