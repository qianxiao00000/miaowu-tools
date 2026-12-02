import React, { useEffect, useRef, useState } from 'react';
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
  LinearProgress,
  Stack,
  TextField,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import { saveOutputFile, showFileInFolder } from '@utils/desktopBridge';
import { useIncomingFile } from '../contexts/IncomingFileContext';

export interface DocumentConverterCardProps {
  accept?: string;
  multiple?: boolean;
  fileHint: string;
  file?: File | null;
  files?: File[];
  onFileChange?: (file: File | null) => void;
  onFilesChange?: (files: File[]) => void;
  allowTextInput?: boolean;
  textInput?: string;
  onTextInputChange?: (value: string) => void;
  textPlaceholder?: string;
  optionsSlot?: React.ReactNode;
  actionLabel: string;
  loading: boolean;
  progressText?: string | null;
  disabled?: boolean;
  onConvert: () => void;
  error?: string | null;
  infoNote?: string | null;
  resultFile: File | null;
  resultPreviewText?: string;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DocumentConverterCard({
  accept,
  multiple = false,
  fileHint,
  file = null,
  files,
  onFileChange,
  onFilesChange,
  allowTextInput = false,
  textInput = '',
  onTextInputChange,
  textPlaceholder,
  optionsSlot,
  actionLabel,
  loading,
  progressText,
  disabled,
  onConvert,
  error,
  infoNote,
  resultFile,
  resultPreviewText
}: DocumentConverterCardProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const inputRef = useRef<HTMLInputElement>(null);
  const { consumeIncomingFiles, consumeIncomingText } = useIncomingFile();
  const [savedPath, setSavedPath] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const selectedFiles = files ?? (file ? [file] : []);

  useEffect(() => {
    const incomingFiles = consumeIncomingFiles();
    if (incomingFiles.length > 0) {
      if (multiple && onFilesChange) {
        onFilesChange(incomingFiles);
      } else if (onFileChange) {
        onFileChange(incomingFiles[0]);
      }
      return;
    }
    if (allowTextInput && onTextInputChange) {
      const incomingText = consumeIncomingText();
      if (incomingText) {
        onTextInputChange(incomingText);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setSavedPath('');
  }, [resultFile]);

  const applySelectedFiles = (list: File[]) => {
    if (multiple && onFilesChange) {
      onFilesChange(list);
    } else if (onFileChange) {
      onFileChange(list[0] || null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const dropped = Array.from(e.dataTransfer.files || []);
    if (dropped.length > 0) {
      applySelectedFiles(
        multiple ? [...selectedFiles, ...dropped] : [dropped[0]]
      );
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
    <Box id="tool" pb={resultFile ? 9 : 2}>
      {/* 左右分栏：左边文件与预览（约 60%），右边设置面板（约 40%）；窄窗口自动上下排列 */}
      <Grid container spacing={2.5} alignItems="flex-start">
        <Grid item xs={12} lg={7}>
          <Stack spacing={2}>
            <Card>
              <CardContent sx={{ p: 2.5 }}>
                <Stack
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  mb={1.5}
                >
                  <Typography fontSize={15} fontWeight={700}>
                    文件{multiple ? '（可多选）' : ''}
                  </Typography>
                  {selectedFiles.length > 0 && (
                    <Button
                      size="small"
                      color="secondary"
                      onClick={() => applySelectedFiles([])}
                      sx={{ fontSize: 12, minWidth: 'auto', py: 0.2 }}
                    >
                      清空 ({selectedFiles.length})
                    </Button>
                  )}
                </Stack>

                <input
                  ref={inputRef}
                  type="file"
                  multiple={multiple}
                  accept={accept}
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const picked = Array.from(e.target.files || []);
                    if (picked.length > 0) {
                      applySelectedFiles(
                        multiple ? [...selectedFiles, ...picked] : [picked[0]]
                      );
                    }
                    e.target.value = '';
                  }}
                />

                <Box
                  onClick={() => inputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={handleDrop}
                  sx={{
                    minHeight: 148,
                    p: 2.5,
                    borderRadius: '10px',
                    border: '1px dashed',
                    borderColor:
                      selectedFiles.length > 0
                        ? 'primary.main'
                        : isDark
                          ? 'rgba(242,241,236,0.22)'
                          : 'rgba(36,34,32,0.22)',
                    backgroundColor:
                      selectedFiles.length > 0
                        ? alpha(theme.palette.primary.main, isDark ? 0.08 : 0.04)
                        : isDark
                          ? 'rgba(21,25,21,0.4)'
                          : '#FAF8F2',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    cursor: 'pointer',
                    transition: 'border-color 0.16s ease',
                    '&:hover': {
                      borderColor: 'primary.main'
                    }
                  }}
                >
                  <Icon
                    icon={
                      selectedFiles.length > 0
                        ? 'mdi:file-check-outline'
                        : 'mdi:tray-arrow-down'
                    }
                    fontSize={28}
                    color={theme.palette.primary.main}
                  />
                  {selectedFiles.length > 0 ? (
                    <Stack
                      direction="row"
                      spacing={0.8}
                      alignItems="center"
                      justifyContent="center"
                      mt={1.2}
                      flexWrap="wrap"
                      useFlexGap
                    >
                      {selectedFiles.map((item, idx) => (
                        <Chip
                          key={`${item.name}-${idx}`}
                          size="small"
                          label={`${item.name} · ${formatSize(item.size)}`}
                          onDelete={(e) => {
                            e.stopPropagation();
                            applySelectedFiles(
                              selectedFiles.filter((_, i) => i !== idx)
                            );
                          }}
                          sx={{ fontWeight: 600, maxWidth: 260 }}
                        />
                      ))}
                      {multiple && (
                        <Chip label="+ 添加" size="small" variant="outlined" />
                      )}
                    </Stack>
                  ) : (
                    <>
                      <Typography fontWeight={700} fontSize={14} mt={1}>
                        点击选择或拖入文件
                      </Typography>
                      <Typography fontSize={12.5} color="text.secondary" mt={0.4}>
                        {fileHint}
                      </Typography>
                    </>
                  )}
                </Box>

                {allowTextInput && onTextInputChange && (
                  <TextField
                    fullWidth
                    multiline
                    minRows={6}
                    maxRows={14}
                    value={textInput}
                    onChange={(e) => onTextInputChange(e.target.value)}
                    placeholder={textPlaceholder}
                    sx={{ mt: 2, '& textarea': { fontSize: 13.5 } }}
                  />
                )}
              </CardContent>
            </Card>

            {resultPreviewText && (
              <Card>
                <CardContent sx={{ p: 2.5 }}>
                  <Typography fontSize={14} fontWeight={700} mb={1.2}>
                    预览
                  </Typography>
                  <Box
                    component="pre"
                    sx={{
                      m: 0,
                      p: 2,
                      borderRadius: '10px',
                      maxHeight: 280,
                      overflow: 'auto',
                      fontSize: 12.5,
                      lineHeight: 1.6,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      backgroundColor: isDark ? '#151915' : '#FAF8F2',
                      border: '1px solid',
                      borderColor: 'divider'
                    }}
                  >
                    {resultPreviewText.slice(0, 2500)}
                    {resultPreviewText.length > 2500
                      ? '\n\n...（预览已截断，保存后可查看完整内容）'
                      : ''}
                  </Box>
                </CardContent>
              </Card>
            )}
          </Stack>
        </Grid>

        {/* 右侧设置与主操作面板 */}
        <Grid item xs={12} lg={5} sx={{ position: { lg: 'sticky' }, top: { lg: 64 } }}>
          <Card>
            <CardContent sx={{ p: 2.5 }}>
              <Typography fontSize={15} fontWeight={700} mb={2}>
                设置
              </Typography>

              {optionsSlot ? (
                <Box mb={2.5}>{optionsSlot}</Box>
              ) : (
                <Typography fontSize={13} color="text.secondary" mb={2.5}>
                  使用默认最佳参数转换，点击下方按钮立即处理。
                </Typography>
              )}

              <Button
                variant="contained"
                size="large"
                fullWidth
                disabled={loading || disabled}
                onClick={onConvert}
                startIcon={
                  loading ? (
                    <CircularProgress size={16} color="inherit" />
                  ) : (
                    <Icon icon="mdi:play" fontSize={18} />
                  )
                }
                sx={{ py: 1.15, fontSize: 14 }}
              >
                {loading ? progressText || '正在处理…' : actionLabel}
              </Button>

              {loading && (
                <LinearProgress sx={{ mt: 1.2, borderRadius: 999, height: 4 }} />
              )}

              {error && (
                <Alert severity="error" sx={{ mt: 1.8, fontSize: 13 }}>
                  {error}
                </Alert>
              )}
              {infoNote && !error && (
                <Alert severity="success" sx={{ mt: 1.8, fontSize: 13 }}>
                  {infoNote}
                </Alert>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* 底部结果条：完成后滑出 */}
      {resultFile && (
        <Box
          sx={{
            position: 'sticky',
            bottom: 16,
            mt: 2.5,
            zIndex: 20,
            px: 2.5,
            py: 1.5,
            borderRadius: '12px',
            border: '1px solid',
            borderColor: 'primary.main',
            backgroundColor: 'background.paper',
            boxShadow: isDark
              ? '0 12px 32px rgba(0,0,0,0.45)'
              : '0 12px 28px rgba(36,34,32,0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1.5
          }}
        >
          <Stack direction="row" spacing={1.2} alignItems="center" minWidth={0}>
            <Icon
              icon="mdi:check-circle"
              fontSize={20}
              color={theme.palette.primary.main}
            />
            <Typography fontSize={14} fontWeight={700} noWrap>
              完成：{resultFile.name}
            </Typography>
            <Typography fontSize={13} color="text.secondary" noWrap>
              · {formatSize(resultFile.size)}
              {savedPath ? ` · 已保存` : ''}
            </Typography>
          </Stack>

          <Stack direction="row" spacing={1}>
            {savedPath && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => showFileInFolder(savedPath)}
                startIcon={<Icon icon="mdi:folder-open-outline" fontSize={16} />}
              >
                打开文件夹
              </Button>
            )}
            <Button
              size="small"
              variant="contained"
              disabled={saving}
              onClick={handleSave}
              startIcon={<Icon icon="mdi:download" fontSize={16} />}
              sx={{ px: 2 }}
            >
              {saving ? '保存中…' : savedPath ? '另存为' : '保存'}
            </Button>
          </Stack>
        </Box>
      )}
    </Box>
  );
}
