import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  IconButton,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import {
  BatchRenameItem,
  BatchRenameResult,
  getLocalFilePath
} from '@utils/desktopBridge';
import { useIncomingFile } from '../../../../contexts/IncomingFileContext';

interface FileEntry {
  id: string;
  originalName: string;
  localPath: string;
  size: number;
}

interface PreviewRow {
  entry: FileEntry;
  newName: string;
  unchanged: boolean;
  hasConflict: boolean;
  hasInvalidChars: boolean;
  emptyName: boolean;
}

const INVALID_FILENAME_RE = /[\\/:*?"<>|]/;

function splitNameAndExt(filename: string): { stem: string; ext: string } {
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx <= 0) {
    return { stem: filename, ext: '' };
  }
  return {
    stem: filename.slice(0, dotIdx),
    ext: filename.slice(dotIdx)
  };
}

function getParentDirKey(localPath: string): string {
  if (!localPath) return '__no_path__';
  const normalized = localPath.replace(/\\/g, '/');
  const idx = normalized.lastIndexOf('/');
  return idx >= 0 ? normalized.slice(0, idx).toLowerCase() : '__root__';
}

function getTodayCompact(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function BatchRename() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const inputRef = useRef<HTMLInputElement>(null);
  const { consumeIncomingFiles } = useIncomingFile();

  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [prefix, setPrefix] = useState<string>('');
  const [suffix, setSuffix] = useState<string>('');
  const [findText, setFindText] = useState<string>('');
  const [replaceText, setReplaceText] = useState<string>('');
  const [enableNumbering, setEnableNumbering] = useState<boolean>(false);
  const [startNumber, setStartNumber] = useState<string>('1');
  const [padDigits, setPadDigits] = useState<string>('3');
  const [addTodayDate, setAddTodayDate] = useState<boolean>(false);

  const [running, setRunning] = useState<boolean>(false);
  const [summary, setSummary] = useState<{
    severity: 'success' | 'warning' | 'error';
    message: string;
    errors: string[];
  } | null>(null);

  const isDesktopSupported = Boolean(window.miaowuFiles?.batchRename);
  const todayStr = useMemo(() => getTodayCompact(), []);

  const appendFiles = (incoming: File[]) => {
    if (!incoming.length) return;
    setSummary(null);
    setEntries((prev) => {
      const existingPaths = new Set(
        prev.map((item) => item.localPath).filter(Boolean)
      );
      const next = [...prev];
      incoming.forEach((f, idx) => {
        const localPath = getLocalFilePath(f);
        if (localPath && existingPaths.has(localPath)) {
          return;
        }
        if (localPath) existingPaths.add(localPath);
        next.push({
          id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 8)}`,
          originalName: f.name,
          localPath,
          size: f.size
        });
      });
      return next;
    });
  };

  useEffect(() => {
    const incoming = consumeIncomingFiles();
    if (incoming.length > 0) {
      appendFiles(incoming);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const previewRows = useMemo<PreviewRow[]>(() => {
    const parsedStart = Number.parseInt(startNumber, 10);
    const safeStart = Number.isFinite(parsedStart) ? parsedStart : 1;
    const parsedDigits = Number.parseInt(padDigits, 10);
    const safeDigits = Number.isFinite(parsedDigits)
      ? Math.min(8, Math.max(1, parsedDigits))
      : 3;

    const draft = entries.map((entry, idx) => {
      const { stem, ext } = splitNameAndExt(entry.originalName);
      let nextStem = stem;

      if (findText) {
        nextStem = nextStem.split(findText).join(replaceText);
      }
      if (prefix) {
        nextStem = `${prefix}${nextStem}`;
      }
      if (addTodayDate) {
        nextStem = `${todayStr}_${nextStem}`;
      }
      if (suffix) {
        nextStem = `${nextStem}${suffix}`;
      }
      if (enableNumbering) {
        const seq = String(safeStart + idx).padStart(safeDigits, '0');
        nextStem = `${nextStem}_${seq}`;
      }

      const newName = `${nextStem}${ext}`;
      return {
        entry,
        newName,
        unchanged: newName === entry.originalName,
        hasInvalidChars: INVALID_FILENAME_RE.test(newName),
        emptyName: !newName.trim() || !nextStem.trim()
      };
    });

    const targetCounter = new Map<string, number>();
    draft.forEach((row) => {
      const key = `${getParentDirKey(
        row.entry.localPath
      )}::${row.newName.toLowerCase()}`;
      targetCounter.set(key, (targetCounter.get(key) || 0) + 1);
    });

    return draft.map((row) => {
      const key = `${getParentDirKey(
        row.entry.localPath
      )}::${row.newName.toLowerCase()}`;
      return {
        ...row,
        hasConflict: (targetCounter.get(key) || 0) > 1
      };
    });
  }, [
    entries,
    prefix,
    suffix,
    findText,
    replaceText,
    enableNumbering,
    startNumber,
    padDigits,
    addTodayDate,
    todayStr
  ]);

  const conflictCount = useMemo(
    () => previewRows.filter((r) => r.hasConflict).length,
    [previewRows]
  );
  const invalidCount = useMemo(
    () => previewRows.filter((r) => r.hasInvalidChars || r.emptyName).length,
    [previewRows]
  );
  const missingPathCount = useMemo(
    () => entries.filter((e) => !e.localPath).length,
    [entries]
  );
  const changedCount = useMemo(
    () => previewRows.filter((r) => !r.unchanged).length,
    [previewRows]
  );

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const dropped = Array.from(e.dataTransfer.files || []);
    appendFiles(dropped);
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= entries.length) return;
    setEntries((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIdx];
      copy[targetIdx] = temp;
      return copy;
    });
  };

  const removeItem = (id: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== id));
    setSummary(null);
  };

  const resetRules = () => {
    setPrefix('');
    setSuffix('');
    setFindText('');
    setReplaceText('');
    setEnableNumbering(false);
    setStartNumber('1');
    setPadDigits('3');
    setAddTodayDate(false);
    setSummary(null);
  };

  const handleBatchRename = async () => {
    if (!window.miaowuFiles?.batchRename) {
      setSummary({
        severity: 'error',
        message:
          '当前环境未检测到喵呜桌面端本地文件引擎，请在「喵呜工具」桌面应用中执行重命名。',
        errors: []
      });
      return;
    }

    if (
      entries.length === 0 ||
      conflictCount > 0 ||
      invalidCount > 0 ||
      missingPathCount > 0
    ) {
      return;
    }

    setRunning(true);
    setSummary(null);
    try {
      const items: BatchRenameItem[] = previewRows.map((row) => ({
        oldPath: row.entry.localPath,
        newName: row.newName
      }));
      const results: BatchRenameResult[] =
        await window.miaowuFiles.batchRename(items);

      let successCount = 0;
      let skippedCount = 0;
      let failedCount = 0;
      const errors: string[] = [];
      const updatedMap = new Map<string, string>();

      results.forEach((res, idx) => {
        const sourceName = previewRows[idx]?.entry.originalName || res.oldPath;
        if (res.ok) {
          if (res.skipped) {
            skippedCount += 1;
          } else {
            successCount += 1;
            if (res.newPath) {
              updatedMap.set(res.oldPath, res.newPath);
            }
          }
        } else {
          failedCount += 1;
          errors.push(`${sourceName}：${res.error || '重命名失败'}`);
        }
      });

      if (updatedMap.size > 0) {
        setEntries((prev) =>
          prev.map((item) => {
            const newPath = updatedMap.get(item.localPath);
            if (!newPath) return item;
            const normalized = newPath.replace(/\\/g, '/');
            const newBase = normalized.slice(normalized.lastIndexOf('/') + 1);
            return {
              ...item,
              localPath: newPath,
              originalName: newBase || item.originalName
            };
          })
        );
      }

      const severity =
        failedCount === 0 ? 'success' : successCount > 0 ? 'warning' : 'error';
      setSummary({
        severity,
        message: `批量重命名完成：成功 ${successCount} 个，跳过未变化 ${skippedCount} 个，失败 ${failedCount} 个。`,
        errors
      });
    } catch (err) {
      setSummary({
        severity: 'error',
        message:
          err instanceof Error ? err.message : '执行批量重命名时发生未知错误。',
        errors: []
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <Stack spacing={2.5} id="tool">
      {!isDesktopSupported && (
        <Alert severity="info" sx={{ borderRadius: '12px' }}>
          当前为浏览器预览环境，您可以测试命名规则和对照表；实际修改本地文件名需在「喵呜工具」桌面端中运行。
        </Alert>
      )}

      {/* 1. 选择或拖入本地文件 */}
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            mb={1.5}
          >
            <Typography fontSize={15.5} fontWeight={700}>
              1. 添加需要重命名的本地文件
            </Typography>
            {entries.length > 0 && (
              <Button
                size="small"
                color="secondary"
                onClick={() => {
                  setEntries([]);
                  setSummary(null);
                }}
              >
                清空列表 ({entries.length})
              </Button>
            )}
          </Stack>

          <input
            ref={inputRef}
            type="file"
            multiple
            style={{ display: 'none' }}
            onChange={(e) => {
              const picked = Array.from(e.target.files || []);
              appendFiles(picked);
              e.target.value = '';
            }}
          />

          <Box
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            sx={{
              p: 3,
              borderRadius: '14px',
              border: `2px dashed ${
                entries.length > 0
                  ? theme.palette.primary.main
                  : isDark
                    ? 'rgba(182, 206, 174, 0.28)'
                    : 'rgba(58, 53, 46, 0.22)'
              }`,
              backgroundColor:
                entries.length > 0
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
              icon={
                entries.length > 0
                  ? 'mdi:file-multiple-outline'
                  : 'mdi:folder-upload-outline'
              }
              fontSize={38}
              color={theme.palette.primary.main}
            />
            <Typography fontWeight={700} fontSize={15} mt={1}>
              {entries.length > 0
                ? `已载入 ${entries.length} 个文件，点击或继续拖入更多文件`
                : '点击多选本地文件，或直接将文件拖放到此处'}
            </Typography>
            <Typography fontSize={13} color="text.secondary" mt={0.5}>
              支持任意类型本地文件 · 直接在原目录安全重命名，自动拦截重名冲突
            </Typography>
          </Box>
        </CardContent>
      </Card>

      {/* 2. 重命名规则组合 */}
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            mb={2}
          >
            <Typography fontSize={15.5} fontWeight={700}>
              2. 设置重命名规则（可任意组合）
            </Typography>
            <Button size="small" onClick={resetRules}>
              重置规则
            </Button>
          </Stack>

          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                label="添加前缀"
                placeholder="例如：项目报告_"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                label="添加后缀（扩展名前）"
                placeholder="例如：_终稿"
                value={suffix}
                onChange={(e) => setSuffix(e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                label="查找内容"
                placeholder="输入要替换的原文字"
                value={findText}
                onChange={(e) => setFindText(e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                label="替换为"
                placeholder="留空表示删除查找到的文字"
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
              />
            </Grid>

            <Grid item xs={12}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={2}
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                flexWrap="wrap"
                useFlexGap
              >
                <FormControlLabel
                  control={
                    <Switch
                      checked={addTodayDate}
                      onChange={(e) => setAddTodayDate(e.target.checked)}
                    />
                  }
                  label={`添加今天日期（${todayStr}_）`}
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={enableNumbering}
                      onChange={(e) => setEnableNumbering(e.target.checked)}
                    />
                  }
                  label="启用自动编号"
                />

                {enableNumbering && (
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <TextField
                      size="small"
                      type="number"
                      label="起始序号"
                      value={startNumber}
                      onChange={(e) => setStartNumber(e.target.value)}
                      inputProps={{ min: 0 }}
                      sx={{ width: 110 }}
                    />
                    <TextField
                      size="small"
                      type="number"
                      label="编号位数"
                      value={padDigits}
                      onChange={(e) => setPadDigits(e.target.value)}
                      inputProps={{ min: 1, max: 8 }}
                      helperText="3 位即 001"
                      sx={{ width: 110 }}
                    />
                  </Stack>
                )}
              </Stack>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* 3. 实时对照预览表与执行 */}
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
              3. 原文件名 → 新文件名对照预览
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Chip
                size="small"
                label={`共 ${entries.length} 个文件`}
                variant="outlined"
              />
              <Chip
                size="small"
                color="primary"
                label={`待改名 ${changedCount} 个`}
                variant="outlined"
              />
              {conflictCount > 0 && (
                <Chip
                  size="small"
                  color="error"
                  label={`重名冲突 ${conflictCount} 个`}
                />
              )}
              {invalidCount > 0 && (
                <Chip
                  size="small"
                  color="error"
                  label={`非法文件名 ${invalidCount} 个`}
                />
              )}
            </Stack>
          </Stack>

          {entries.length === 0 ? (
            <Box
              sx={{
                py: 4,
                textAlign: 'center',
                borderRadius: '12px',
                backgroundColor: isDark ? 'rgba(21, 26, 21, 0.35)' : '#FCFBF7'
              }}
            >
              <Typography color="text.secondary" fontSize={14}>
                请先在上方添加文件，规则修改后将在此实时预览新文件名
              </Typography>
            </Box>
          ) : (
            <TableContainer
              sx={{
                maxHeight: 380,
                borderRadius: '12px',
                border: isDark
                  ? '1px solid rgba(182, 206, 174, 0.16)'
                  : '1px solid rgba(58, 53, 46, 0.12)'
              }}
            >
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700, width: 56 }}>#</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>原文件名</TableCell>
                    <TableCell
                      sx={{ fontWeight: 700, width: 36 }}
                      align="center"
                    >
                      →
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>新文件名</TableCell>
                    <TableCell sx={{ fontWeight: 700, width: 110 }}>
                      状态
                    </TableCell>
                    <TableCell
                      sx={{ fontWeight: 700, width: 112 }}
                      align="right"
                    >
                      操作
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {previewRows.map((row, idx) => {
                    const isErrorRow =
                      row.hasConflict || row.hasInvalidChars || row.emptyName;
                    return (
                      <TableRow
                        key={row.entry.id}
                        sx={{
                          backgroundColor: isErrorRow
                            ? alpha(
                                theme.palette.error.main,
                                isDark ? 0.18 : 0.08
                              )
                            : undefined
                        }}
                      >
                        <TableCell>{idx + 1}</TableCell>
                        <TableCell>
                          <Typography
                            fontSize={13.5}
                            sx={{ wordBreak: 'break-all' }}
                          >
                            {row.entry.originalName}
                          </Typography>
                          <Typography
                            fontSize={11.5}
                            color="text.secondary"
                            sx={{ wordBreak: 'break-all' }}
                          >
                            {formatSize(row.entry.size)}
                            {row.entry.localPath
                              ? ''
                              : ' · 未获取到真实本地路径'}
                          </Typography>
                        </TableCell>
                        <TableCell align="center">
                          <Icon
                            icon="mdi:arrow-right"
                            fontSize={16}
                            color={
                              isErrorRow
                                ? theme.palette.error.main
                                : theme.palette.text.secondary
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <Typography
                            fontSize={13.5}
                            fontWeight={row.unchanged ? 400 : 700}
                            color={
                              isErrorRow
                                ? 'error.main'
                                : row.unchanged
                                  ? 'text.secondary'
                                  : 'primary.main'
                            }
                            sx={{ wordBreak: 'break-all' }}
                          >
                            {row.newName}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          {row.hasConflict ? (
                            <Chip size="small" color="error" label="重名冲突" />
                          ) : row.hasInvalidChars || row.emptyName ? (
                            <Chip size="small" color="error" label="名称无效" />
                          ) : row.unchanged ? (
                            <Chip
                              size="small"
                              variant="outlined"
                              label="无变化"
                            />
                          ) : (
                            <Chip
                              size="small"
                              color="success"
                              variant="outlined"
                              label="就绪"
                            />
                          )}
                        </TableCell>
                        <TableCell align="right">
                          <Tooltip title="上移">
                            <span>
                              <IconButton
                                size="small"
                                disabled={idx === 0}
                                onClick={() => moveItem(idx, -1)}
                              >
                                <Icon icon="mdi:arrow-up" fontSize={16} />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="下移">
                            <span>
                              <IconButton
                                size="small"
                                disabled={idx === entries.length - 1}
                                onClick={() => moveItem(idx, 1)}
                              >
                                <Icon icon="mdi:arrow-down" fontSize={16} />
                              </IconButton>
                            </span>
                          </Tooltip>
                          <Tooltip title="移除">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => removeItem(row.entry.id)}
                            >
                              <Icon icon="mdi:close" fontSize={16} />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}

          {conflictCount > 0 && (
            <Alert severity="error" sx={{ mt: 2, borderRadius: '12px' }}>
              检测到 {conflictCount}{' '}
              个文件存在重名冲突（已标红），请开启「自动编号」或调整前缀/后缀后再执行。
            </Alert>
          )}
          {invalidCount > 0 && (
            <Alert severity="error" sx={{ mt: 2, borderRadius: '12px' }}>
              存在空文件名或包含系统非法字符（\ / : * ? &quot; &lt; &gt;
              |）的项，请检查重命名规则。
            </Alert>
          )}
          {missingPathCount > 0 && entries.length > 0 && (
            <Alert severity="warning" sx={{ mt: 2, borderRadius: '12px' }}>
              有 {missingPathCount}{' '}
              个文件未获取到本地磁盘路径，无法直接改名（请在喵呜工具桌面端拖入或选择文件）。
            </Alert>
          )}

          <Button
            variant="contained"
            size="large"
            fullWidth
            disabled={
              running ||
              entries.length === 0 ||
              changedCount === 0 ||
              conflictCount > 0 ||
              invalidCount > 0 ||
              missingPathCount > 0 ||
              !isDesktopSupported
            }
            onClick={handleBatchRename}
            startIcon={
              running ? (
                <CircularProgress size={18} color="inherit" />
              ) : (
                <Icon icon="mdi:rename-box-outline" fontSize={20} />
              )
            }
            sx={{ mt: 2.5, py: 1.3, fontSize: 15.5, borderRadius: '12px' }}
          >
            {running
              ? '正在批量重命名，请稍候...'
              : `立即批量重命名（${changedCount} 个文件）`}
          </Button>

          {summary && (
            <Alert
              severity={summary.severity}
              sx={{ mt: 2, borderRadius: '12px' }}
            >
              <Typography fontWeight={700} fontSize={14}>
                {summary.message}
              </Typography>
              {summary.errors.length > 0 && (
                <Box component="ul" sx={{ m: 0, mt: 0.8, pl: 2.2 }}>
                  {summary.errors.slice(0, 10).map((errMsg, idx) => (
                    <li key={idx}>
                      <Typography fontSize={13}>{errMsg}</Typography>
                    </li>
                  ))}
                </Box>
              )}
            </Alert>
          )}
        </CardContent>
      </Card>
    </Stack>
  );
}
