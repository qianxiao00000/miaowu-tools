import React, { useState } from 'react';
import { FormControl, InputLabel, MenuItem, Select } from '@mui/material';
import { ToolComponentProps } from '@tools/defineTool';
import DocumentConverterCard from '@components/DocumentConverterCard';
import { convertDocxToTextFormat, packFilesToZip } from '@utils/documentEngine';

export default function WordToMarkdown(_props: ToolComponentProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [target, setTarget] = useState<'md' | 'html' | 'txt'>('md');
  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [previewText, setPreviewText] = useState<string>('');

  const handleConvert = async () => {
    if (files.length === 0) return;
    setLoading(true);
    setError(null);
    setInfoNote(null);
    setResultFile(null);
    setPreviewText('');
    try {
      if (files.length === 1) {
        const { file: outFile, previewText: text } = await convertDocxToTextFormat(
          files[0],
          target
        );
        setResultFile(outFile);
        setPreviewText(text);
        setInfoNote(`已成功转换为 ${target.toUpperCase()} 格式。`);
      } else {
        const outputs: File[] = [];
        for (let i = 0; i < files.length; i++) {
          setProgressText(`正在批量转换 (${i + 1}/${files.length})：${files[i].name}`);
          const { file: outFile } = await convertDocxToTextFormat(files[i], target);
          outputs.push(outFile);
        }
        const zipFile = await packFilesToZip(outputs, `Word批量转${target.toUpperCase()}.zip`);
        setResultFile(zipFile);
        setInfoNote(`已批量转换 ${outputs.length} 份 Word 文档并打包为 ZIP。`);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '转换失败，请确认文件为标准 .docx 格式。'
      );
    } finally {
      setLoading(false);
      setProgressText(null);
    }
  };

  return (
    <DocumentConverterCard
      accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      multiple
      fileHint="支持单个或多个 Word (.docx) 文档批量导出"
      files={files}
      onFilesChange={(list) => {
        setFiles(list);
        setError(null);
        setResultFile(null);
      }}
      actionLabel={
        files.length > 1
          ? `批量转换 ${files.length} 份为 ${target.toUpperCase()}（打包 ZIP）`
          : `开始转换为 ${target.toUpperCase()}`
      }
      loading={loading}
      progressText={progressText}
      disabled={files.length === 0}
      onConvert={handleConvert}
      error={error}
      infoNote={infoNote}
      resultFile={resultFile}
      resultPreviewText={previewText}
      optionsSlot={
        <FormControl fullWidth size="small" sx={{ maxWidth: 320 }}>
          <InputLabel>目标格式</InputLabel>
          <Select
            value={target}
            label="目标格式"
            onChange={(e) => setTarget(e.target.value as 'md' | 'html' | 'txt')}
          >
            <MenuItem value="md">Markdown (.md)</MenuItem>
            <MenuItem value="html">网页文件 (.html)</MenuItem>
            <MenuItem value="txt">纯文本 (.txt)</MenuItem>
          </Select>
        </FormControl>
      }
    />
  );
}
