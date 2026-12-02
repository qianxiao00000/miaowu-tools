import React, { useState } from 'react';
import { FormControl, Grid, InputLabel, MenuItem, Select } from '@mui/material';
import { ToolComponentProps } from '@tools/defineTool';
import DocumentConverterCard from '@components/DocumentConverterCard';
import { convertMarkdownToTarget, stripExtension } from '@utils/documentEngine';

export default function MarkdownToDoc(_props: ToolComponentProps) {
  const [file, setFile] = useState<File | null>(null);
  const [textInput, setTextInput] = useState<string>('');
  const [target, setTarget] = useState<'pdf' | 'docx' | 'html'>('pdf');
  const [margin, setMargin] = useState<'narrow' | 'normal'>('normal');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [resultFile, setResultFile] = useState<File | null>(null);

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
      const baseName = file ? stripExtension(file.name) : 'markdown-export';
      const { file: outFile } = await convertMarkdownToTarget(
        content,
        baseName,
        target,
        { margin }
      );
      setResultFile(outFile);
      setInfoNote(`Markdown 已成功导出为 ${target.toUpperCase()} 文件。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Markdown 转换失败。');
    } finally {
      setLoading(false);
    }
  };

  return (
    <DocumentConverterCard
      accept=".md,.markdown,.txt,text/markdown,text/plain"
      fileHint="支持 .md / .markdown 文件，或在下方直接粘贴 Markdown 内容"
      file={file}
      onFileChange={handleFileChange}
      allowTextInput
      textInput={textInput}
      onTextInputChange={setTextInput}
      textPlaceholder="# 在这里输入或粘贴 Markdown 内容..."
      actionLabel={`开始转换为 ${target.toUpperCase()}`}
      loading={loading}
      disabled={!textInput.trim()}
      onConvert={handleConvert}
      error={error}
      infoNote={infoNote}
      resultFile={resultFile}
      optionsSlot={
        <Grid container spacing={1.8}>
          <Grid item xs={12}>
            <FormControl fullWidth size="small">
              <InputLabel>目标格式</InputLabel>
              <Select
                value={target}
                label="目标格式"
                onChange={(e) =>
                  setTarget(e.target.value as 'pdf' | 'docx' | 'html')
                }
              >
                <MenuItem value="pdf">矢量 PDF (.pdf)</MenuItem>
                <MenuItem value="docx">Word 文档 (.docx)</MenuItem>
                <MenuItem value="html">独立网页 (.html)</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          {target === 'pdf' && (
            <Grid item xs={12}>
              <FormControl fullWidth size="small">
                <InputLabel>PDF 页边距</InputLabel>
                <Select
                  value={margin}
                  label="PDF 页边距"
                  onChange={(e) => setMargin(e.target.value as 'narrow' | 'normal')}
                >
                  <MenuItem value="normal">标准边距（舒适阅读）</MenuItem>
                  <MenuItem value="narrow">窄边距（容纳更多内容）</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          )}
        </Grid>
      }
    />
  );
}
