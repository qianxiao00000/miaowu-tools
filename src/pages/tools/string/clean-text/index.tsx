import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  FormControlLabel,
  Grid,
  Stack,
  Switch,
  TextField,
  Typography,
  useTheme
} from '@mui/material';
import { Icon } from '@iconify/react';
import { saveOutputFile, showFileInFolder } from '@utils/desktopBridge';
import { useIncomingFile } from '../../../../contexts/IncomingFileContext';

interface CleanOptions {
  mergeBrokenLines: boolean;
  addCjkSpacing: boolean;
  collapseBlankLines: boolean;
  toChinesePunctuation: boolean;
  trimLines: boolean;
}

const SAMPLE_TEXT = `深度学习在自然语言处理领域取得了显
著进展，尤其是基于Transformer架构的大语言模
型在2024年表现突出。

然而，从PDF论文中直接复制文字时，经常会出
现大量异常断行、多余空格以及中英文混排不美观的问题：
1. 每行固定宽度强制换行导致句子被截断。
2. 中英文如GPT4与中文之间缺少合理间距。



通过一键排版清洗，可自动还原自然段，保留标点结尾与列表结构！`;

const SENTENCE_END_RE = /[。！？：；.!?:;”’"」』）】\]…]$/;
const LIST_OR_HEADING_START_RE =
  /^(?:#{1,6}\s+|[-*•·▪●]\s+|\d+[.、)）]\s*|（\d+）\s*|\(\d+\)\s*|[一二三四五六七八九十]+[、.．]\s*|第[一二三四五六七八九十百千万0-9]+[章节条款部分]\s*)/;
const CJK_CHAR_RE = /[\u4e00-\u9fff\u3400-\u4dbf]/;
const LATIN_OR_DIGIT_RE = /[A-Za-z0-9]/;

function mergePdfBrokenLines(text: string): string {
  const lines = text.split('\n');
  const output: string[] = [];
  let buffer = '';

  const flushBuffer = () => {
    if (buffer) {
      output.push(buffer);
      buffer = '';
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushBuffer();
      output.push('');
      continue;
    }

    if (!buffer) {
      buffer = trimmed;
      continue;
    }

    const prevEndsSentence = SENTENCE_END_RE.test(buffer);
    const nextStartsNewBlock = LIST_OR_HEADING_START_RE.test(trimmed);

    if (prevEndsSentence || nextStartsNewBlock) {
      flushBuffer();
      buffer = trimmed;
      continue;
    }

    // 处理英文行尾连字符断词（如 "trans-\nformer" -> "transformer"）
    if (/[A-Za-z]-$/.test(buffer) && /^[A-Za-z]/.test(trimmed)) {
      buffer = buffer.slice(0, -1) + trimmed;
      continue;
    }

    const prevLast = buffer[buffer.length - 1];
    const nextFirst = trimmed[0];
    const needsSpace =
      (LATIN_OR_DIGIT_RE.test(prevLast) && LATIN_OR_DIGIT_RE.test(nextFirst)) ||
      (/[A-Za-z0-9,.;:!?)]/.test(prevLast) &&
        LATIN_OR_DIGIT_RE.test(nextFirst));

    buffer = needsSpace ? `${buffer} ${trimmed}` : `${buffer}${trimmed}`;
  }

  flushBuffer();
  return output.join('\n');
}

function addCjkLatinSpaces(text: string): string {
  return text
    .replace(/([\u4e00-\u9fff\u3400-\u4dbf])([A-Za-z0-9])/g, '$1 $2')
    .replace(/([A-Za-z0-9])([\u4e00-\u9fff\u3400-\u4dbf])/g, '$1 $2');
}

function convertToChinesePunctuation(text: string): string {
  return text
    .replace(/,/g, '，')
    .replace(/\?/g, '？')
    .replace(/!/g, '！')
    .replace(/;/g, '；')
    .replace(/(?<!https?|ftp):/g, '：')
    .replace(/\(/g, '（')
    .replace(/\)/g, '）')
    .replace(/(?<![0-9])\.(?![0-9.])/g, (match, offset, full) => {
      const prev = offset > 0 ? full[offset - 1] : '';
      return CJK_CHAR_RE.test(prev) ? '。' : match;
    });
}

function cleanDocumentText(input: string, options: CleanOptions): string {
  if (!input) return '';

  let result = input.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  if (options.trimLines) {
    result = result
      .split('\n')
      .map((line) => line.replace(/^[\s\u3000]+|[\s\u3000]+$/g, ''))
      .join('\n');
  }

  if (options.mergeBrokenLines) {
    result = mergePdfBrokenLines(result);
  }

  if (options.collapseBlankLines) {
    result = result.replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
  }

  if (options.toChinesePunctuation) {
    result = convertToChinesePunctuation(result);
  }

  if (options.addCjkSpacing) {
    result = addCjkLatinSpaces(result);
  }

  if (options.trimLines) {
    result = result
      .split('\n')
      .map((line) => line.replace(/^[\s\u3000]+|[\s\u3000]+$/g, ''))
      .join('\n');
  }

  return result;
}

function getTextStats(text: string): { chars: number; lines: number } {
  if (!text) return { chars: 0, lines: 0 };
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return {
    chars: normalized.length,
    lines: normalized.split('\n').length
  };
}

export default function CleanText() {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { consumeIncomingText } = useIncomingFile();

  const [input, setInput] = useState<string>('');
  const [options, setOptions] = useState<CleanOptions>({
    mergeBrokenLines: true,
    addCjkSpacing: true,
    collapseBlankLines: true,
    toChinesePunctuation: false,
    trimLines: true
  });
  const [copied, setCopied] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [savedPath, setSavedPath] = useState<string>('');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const incomingText = consumeIncomingText();
    if (incomingText) {
      setInput(incomingText);
      setNotice('已自动载入您粘贴的文本并完成实时排版清洗。');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cleanedText = useMemo(
    () => cleanDocumentText(input, options),
    [input, options]
  );

  const beforeStats = useMemo(() => getTextStats(input), [input]);
  const afterStats = useMemo(() => getTextStats(cleanedText), [cleanedText]);

  const toggleOption = (key: keyof CleanOptions) => {
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCopy = async () => {
    if (!cleanedText) return;
    try {
      await navigator.clipboard.writeText(cleanedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setNotice('复制失败，请手动选中右侧文本复制。');
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setInput(text);
        setNotice(null);
      }
    } catch {
      setNotice('无法直接读取剪贴板，请点击输入框后按 Ctrl+V 粘贴。');
    }
  };

  const handleExportTxt = async () => {
    if (!cleanedText) return;
    setSaving(true);
    setSavedPath('');
    try {
      const file = new File([cleanedText], '排版清洗结果.txt', {
        type: 'text/plain;charset=utf-8'
      });
      const res = await saveOutputFile(file);
      if (res.saved) {
        if (res.filePath) {
          setSavedPath(res.filePath);
          setNotice(`已导出为 TXT 文件：${res.filePath}`);
        } else {
          setNotice('已导出「排版清洗结果.txt」。');
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const inputBg = isDark ? 'rgba(21, 26, 21, 0.45)' : '#FCFBF7';
  const lineDiff = beforeStats.lines - afterStats.lines;

  return (
    <Stack spacing={2.5} id="tool">
      {/* 1. 清洗规则开关 */}
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Typography fontSize={15.5} fontWeight={700} mb={1.2}>
            1. 选择排版清洗规则
          </Typography>
          <Grid container spacing={1}>
            <Grid item xs={12} sm={6} md={4}>
              <FormControlLabel
                control={
                  <Switch
                    checked={options.mergeBrokenLines}
                    onChange={() => toggleOption('mergeBrokenLines')}
                  />
                }
                label="合并 PDF 异常断行（保留自然段）"
              />
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <FormControlLabel
                control={
                  <Switch
                    checked={options.addCjkSpacing}
                    onChange={() => toggleOption('addCjkSpacing')}
                  />
                }
                label="中英文及数字间自动补空格"
              />
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <FormControlLabel
                control={
                  <Switch
                    checked={options.collapseBlankLines}
                    onChange={() => toggleOption('collapseBlankLines')}
                  />
                }
                label="去除多余连续空行"
              />
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <FormControlLabel
                control={
                  <Switch
                    checked={options.trimLines}
                    onChange={() => toggleOption('trimLines')}
                  />
                }
                label="去除每行首尾空格"
              />
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <FormControlLabel
                control={
                  <Switch
                    checked={options.toChinesePunctuation}
                    onChange={() => toggleOption('toChinesePunctuation')}
                  />
                }
                label="英文半角标点转中文全角"
              />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* 2. 左右实时对比与导出 */}
      <Grid container spacing={2.5}>
        <Grid item xs={12} md={6}>
          <Card sx={{ height: '100%' }}>
            <CardContent sx={{ p: 3 }}>
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                spacing={1}
                mb={1.5}
                flexWrap="wrap"
                useFlexGap
              >
                <Typography fontSize={15.5} fontWeight={700}>
                  原始文本
                </Typography>
                <Stack direction="row" spacing={1}>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={handlePasteClipboard}
                    startIcon={<Icon icon="mdi:content-paste" fontSize={16} />}
                  >
                    粘贴
                  </Button>
                  <Button
                    size="small"
                    variant="text"
                    onClick={() => {
                      setInput(SAMPLE_TEXT);
                      setNotice(null);
                    }}
                  >
                    载入示例
                  </Button>
                  {input && (
                    <Button
                      size="small"
                      color="secondary"
                      onClick={() => {
                        setInput('');
                        setSavedPath('');
                        setNotice(null);
                      }}
                    >
                      清空
                    </Button>
                  )}
                </Stack>
              </Stack>

              <TextField
                fullWidth
                multiline
                minRows={13}
                maxRows={20}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="在此粘贴从 PDF、论文、网页或电子书复制出来的凌乱文本..."
                sx={{
                  '& .MuiOutlinedInput-root': {
                    borderRadius: '12px',
                    backgroundColor: inputBg,
                    lineHeight: 1.75
                  }
                }}
              />

              <Stack
                direction="row"
                spacing={1}
                mt={1.5}
                flexWrap="wrap"
                useFlexGap
              >
                <Chip
                  size="small"
                  variant="outlined"
                  label={`清洗前：${beforeStats.chars} 字`}
                />
                <Chip
                  size="small"
                  variant="outlined"
                  label={`${beforeStats.lines} 行`}
                />
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card sx={{ height: '100%' }}>
            <CardContent sx={{ p: 3 }}>
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                spacing={1}
                mb={1.5}
                flexWrap="wrap"
                useFlexGap
              >
                <Typography fontSize={15.5} fontWeight={700}>
                  清洗结果（实时生成）
                </Typography>
                <Stack direction="row" spacing={1}>
                  <Button
                    size="small"
                    variant="contained"
                    disabled={!cleanedText}
                    onClick={handleCopy}
                    startIcon={
                      <Icon
                        icon={copied ? 'mdi:check' : 'mdi:content-copy'}
                        fontSize={16}
                      />
                    }
                  >
                    {copied ? '已复制' : '一键复制'}
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={!cleanedText || saving}
                    onClick={handleExportTxt}
                    startIcon={
                      <Icon icon="mdi:file-export-outline" fontSize={16} />
                    }
                  >
                    {saving ? '导出中...' : '导出 TXT'}
                  </Button>
                </Stack>
              </Stack>

              <TextField
                fullWidth
                multiline
                minRows={13}
                maxRows={20}
                value={cleanedText}
                InputProps={{ readOnly: true }}
                placeholder="排版清洗后的整洁文本将实时显示在这里..."
                sx={{
                  '& .MuiOutlinedInput-root': {
                    borderRadius: '12px',
                    backgroundColor: inputBg,
                    lineHeight: 1.75
                  }
                }}
              />

              <Stack
                direction="row"
                spacing={1}
                mt={1.5}
                alignItems="center"
                flexWrap="wrap"
                useFlexGap
              >
                <Chip
                  size="small"
                  color="primary"
                  variant="outlined"
                  label={`清洗后：${afterStats.chars} 字`}
                />
                <Chip
                  size="small"
                  color="primary"
                  variant="outlined"
                  label={`${afterStats.lines} 行`}
                />
                {lineDiff > 0 && (
                  <Chip
                    size="small"
                    color="success"
                    label={`已合并 ${lineDiff} 处断行/空行`}
                  />
                )}
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {notice && (
        <Alert
          severity="success"
          sx={{ borderRadius: '12px' }}
          action={
            savedPath ? (
              <Button
                color="inherit"
                size="small"
                onClick={() => showFileInFolder(savedPath)}
              >
                打开所在文件夹
              </Button>
            ) : undefined
          }
        >
          <Box>{notice}</Box>
        </Alert>
      )}
    </Stack>
  );
}
