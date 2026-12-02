import React, { useState } from 'react';
import {
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  TextField
} from '@mui/material';
import DocumentConverterCard from '@components/DocumentConverterCard';
import { convertSubtitles, stripExtension } from '@utils/documentEngine';

type SubtitleTarget = 'srt' | 'vtt' | 'txt';

const TARGET_LABEL: Record<SubtitleTarget, string> = {
  srt: 'SRT 字幕',
  vtt: 'WebVTT 字幕',
  txt: '纯文字稿 TXT'
};

export default function SubtitleConverter() {
  const [file, setFile] = useState<File | null>(null);
  const [textInput, setTextInput] = useState<string>('');
  const [target, setTarget] = useState<SubtitleTarget>('srt');
  const [offsetText, setOffsetText] = useState<string>('0');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [previewText, setPreviewText] = useState<string>('');

  const handleFileChange = async (f: File | null) => {
    setFile(f);
    setError(null);
    setInfoNote(null);
    setResultFile(null);
    setPreviewText('');
    if (f) {
      try {
        const content = await f.text();
        setTextInput(content);
      } catch {
        setError('读取字幕文件失败，请确认文件为 UTF-8 文本编码。');
      }
    }
  };

  const handleConvert = () => {
    const content = textInput.trim();
    if (!content) return;

    const trimmedOffset = offsetText.trim();
    const offsetSeconds = trimmedOffset === '' ? 0 : Number(trimmedOffset);
    if (!Number.isFinite(offsetSeconds)) {
      setError('时间轴偏移秒数格式无效，请输入有效数字（如 1.5 或 -2）。');
      return;
    }

    setLoading(true);
    setError(null);
    setInfoNote(null);
    setResultFile(null);
    setPreviewText('');

    try {
      const baseName = file ? stripExtension(file.name) : 'subtitles';
      const {
        file: outFile,
        previewText: preview,
        cueCount
      } = convertSubtitles(content, baseName, target, offsetSeconds);

      setResultFile(outFile);
      setPreviewText(preview);

      const offsetDesc =
        target !== 'txt' && offsetSeconds !== 0
          ? `，时间轴已整体${offsetSeconds > 0 ? '延后' : '提前'} ${Math.abs(
              offsetSeconds
            )} 秒`
          : '';
      setInfoNote(
        `共解析 ${cueCount} 条字幕${offsetDesc}，已成功生成 ${TARGET_LABEL[target]}。`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '字幕转换失败，请检查内容是否为标准 SRT / VTT / ASS / SSA 格式。'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <DocumentConverterCard
      accept=".srt,.vtt,.ass,.ssa,text/plain,text/vtt"
      fileHint="支持 .srt / .vtt / .ass / .ssa 字幕文件，或在下方直接粘贴字幕内容"
      file={file}
      onFileChange={handleFileChange}
      allowTextInput
      textInput={textInput}
      onTextInputChange={(val) => {
        setTextInput(val);
        setError(null);
      }}
      textPlaceholder={
        '在此粘贴 SRT / VTT / ASS 字幕内容，例如：\n1\n00:00:01,000 --> 00:00:03,500\n欢迎使用喵呜工具字幕转换器'
      }
      actionLabel={`开始转换为 ${TARGET_LABEL[target]}`}
      loading={loading}
      disabled={!textInput.trim()}
      onConvert={handleConvert}
      error={error}
      infoNote={infoNote}
      resultFile={resultFile}
      resultPreviewText={previewText}
      optionsSlot={
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <FormControl fullWidth size="small">
              <InputLabel>目标格式</InputLabel>
              <Select
                value={target}
                label="目标格式"
                onChange={(e) => setTarget(e.target.value as SubtitleTarget)}
              >
                <MenuItem value="srt">SRT 字幕 (.srt)</MenuItem>
                <MenuItem value="vtt">WebVTT 字幕 (.vtt)</MenuItem>
                <MenuItem value="txt">纯文字稿提取 (.txt)</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              size="small"
              type="number"
              label="时间轴整体偏移（秒）"
              value={offsetText}
              disabled={target === 'txt'}
              onChange={(e) => setOffsetText(e.target.value)}
              inputProps={{ step: '0.5' }}
              helperText={
                target === 'txt'
                  ? '提取纯文字稿时不包含时间轴'
                  : '正数延后、负数提前（例如 1.5 或 -2，默认 0）'
              }
            />
          </Grid>
        </Grid>
      }
    />
  );
}
