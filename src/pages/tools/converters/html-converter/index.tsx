import React, { useState } from 'react';
import { FormControl, Grid, InputLabel, MenuItem, Select } from '@mui/material';
import { ToolComponentProps } from '@tools/defineTool';
import DocumentConverterCard from '@components/DocumentConverterCard';
import { convertHtmlToTarget, stripExtension } from '@utils/documentEngine';

export default function HtmlConverter(_props: ToolComponentProps) {
  const [file, setFile] = useState<File | null>(null);
  const [textInput, setTextInput] = useState<string>('');
  const [target, setTarget] = useState<'pdf' | 'docx' | 'md'>('pdf');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [previewText, setPreviewText] = useState<string>('');

  const handleFileChange = async (f: File | null) => {
    setFile(f);
    setError(null);
    setResultFile(null);
    if (f) {
      const content = await f.text();
      setTextInput(content);
    }
  };

  const handleConvert = async () => {
    const content = textInput.trim();
    if (!content) return;
    setLoading(true);
    setError(null);
    setInfoNote(null);
    setResultFile(null);
    try {
      const baseName = file ? stripExtension(file.name) : 'webpage-export';
      const { file: outFile, previewText: text } = await convertHtmlToTarget(
        content,
        baseName,
        target,
        { landscape: orientation === 'landscape' }
      );
      setResultFile(outFile);
      setPreviewText(target === 'pdf' ? '' : text);
      setInfoNote(`HTML 已成功转换为 ${target.toUpperCase()} 文件。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'HTML 转换失败。');
    } finally {
      setLoading(false);
    }
  };

  return (
    <DocumentConverterCard
      accept=".html,.htm,text/html"
      fileHint="支持 .html / .htm 网页文件，或直接粘贴 HTML 源码"
      file={file}
      onFileChange={handleFileChange}
      allowTextInput
      textInput={textInput}
      onTextInputChange={setTextInput}
      textPlaceholder="<h1>标题</h1><p>在这里粘贴 HTML 内容...</p>"
      actionLabel={`开始转换为 ${target.toUpperCase()}`}
      loading={loading}
      disabled={!textInput.trim()}
      onConvert={handleConvert}
      error={error}
      infoNote={infoNote}
      resultFile={resultFile}
      resultPreviewText={previewText}
      optionsSlot={
        <Grid container spacing={1.8}>
          <Grid item xs={12}>
            <FormControl fullWidth size="small">
              <InputLabel>目标格式</InputLabel>
              <Select
                value={target}
                label="目标格式"
                onChange={(e) => setTarget(e.target.value as 'pdf' | 'docx' | 'md')}
              >
                <MenuItem value="pdf">矢量 PDF (.pdf)</MenuItem>
                <MenuItem value="docx">Word 文档 (.docx)</MenuItem>
                <MenuItem value="md">Markdown (.md)</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          {target === 'pdf' && (
            <Grid item xs={12}>
              <FormControl fullWidth size="small">
                <InputLabel>页面方向</InputLabel>
                <Select
                  value={orientation}
                  label="页面方向"
                  onChange={(e) =>
                    setOrientation(e.target.value as 'portrait' | 'landscape')
                  }
                >
                  <MenuItem value="portrait">纵向</MenuItem>
                  <MenuItem value="landscape">横向</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          )}
        </Grid>
      }
    />
  );
}
