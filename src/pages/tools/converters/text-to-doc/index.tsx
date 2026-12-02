import React, { useState } from 'react';
import { FormControl, Grid, InputLabel, MenuItem, Select } from '@mui/material';
import { ToolComponentProps } from '@tools/defineTool';
import DocumentConverterCard from '@components/DocumentConverterCard';
import { convertTextToTarget, stripExtension } from '@utils/documentEngine';

export default function TextToDoc(_props: ToolComponentProps) {
  const [file, setFile] = useState<File | null>(null);
  const [textInput, setTextInput] = useState<string>('');
  const [target, setTarget] = useState<'pdf' | 'docx'>('pdf');
  const [fontSize, setFontSize] = useState<number>(14);
  const [lineHeight, setLineHeight] = useState<number>(1.8);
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
    const content = textInput;
    if (!content.trim()) return;
    setLoading(true);
    setError(null);
    setInfoNote(null);
    setResultFile(null);
    try {
      const baseName = file ? stripExtension(file.name) : 'text-export';
      const { file: outFile } = await convertTextToTarget(
        content,
        baseName,
        target,
        { fontSize, lineHeight }
      );
      setResultFile(outFile);
      setInfoNote(`纯文本已成功排版并导出为 ${target.toUpperCase()} 文档。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '纯文本转换失败。');
    } finally {
      setLoading(false);
    }
  };

  return (
    <DocumentConverterCard
      accept=".txt,.log,.md,text/plain"
      fileHint="支持 .txt / .log 纯文本文件，或直接粘贴文字内容"
      file={file}
      onFileChange={handleFileChange}
      allowTextInput
      textInput={textInput}
      onTextInputChange={setTextInput}
      textPlaceholder="在这里输入或粘贴需要排版的文字内容..."
      actionLabel={target === 'pdf' ? '生成 PDF 文档' : '生成 Word (.docx) 文档'}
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
                onChange={(e) => setTarget(e.target.value as 'pdf' | 'docx')}
              >
                <MenuItem value="pdf">矢量 PDF (.pdf)</MenuItem>
                <MenuItem value="docx">Word 文档 (.docx)</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12}>
            <FormControl fullWidth size="small">
              <InputLabel>正文字号</InputLabel>
              <Select
                value={fontSize}
                label="正文字号"
                onChange={(e) => setFontSize(Number(e.target.value))}
              >
                <MenuItem value={12}>较小 (12px)</MenuItem>
                <MenuItem value={14}>标准 (14px)</MenuItem>
                <MenuItem value={16}>舒适 (16px)</MenuItem>
                <MenuItem value={18}>大号 (18px)</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12}>
            <FormControl fullWidth size="small">
              <InputLabel>行距</InputLabel>
              <Select
                value={lineHeight}
                label="行距"
                onChange={(e) => setLineHeight(Number(e.target.value))}
              >
                <MenuItem value={1.5}>紧凑 (1.5x)</MenuItem>
                <MenuItem value={1.8}>标准 (1.8x)</MenuItem>
                <MenuItem value={2.1}>宽松 (2.1x)</MenuItem>
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      }
    />
  );
}
