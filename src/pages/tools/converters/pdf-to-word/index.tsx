import React, { useState } from 'react';
import { FormControl, InputLabel, MenuItem, Select } from '@mui/material';
import { ToolComponentProps } from '@tools/defineTool';
import DocumentConverterCard from '@components/DocumentConverterCard';
import { convertPdfToDocument, packFilesToZip } from '@utils/documentEngine';

export default function PdfToWord(_props: ToolComponentProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [target, setTarget] = useState<'docx' | 'md' | 'txt'>('docx');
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
        const { file: outFile, previewText: text, pageCount } =
          await convertPdfToDocument(files[0], target);
        setResultFile(outFile);
        setPreviewText(text);
        setInfoNote(
          `已解析共 ${pageCount} 页 PDF 内容并导出为 ${target.toUpperCase()}（纯文本结构提取，复杂多栏版式可能需微调）。`
        );
      } else {
        const outputs: File[] = [];
        for (let i = 0; i < files.length; i++) {
          setProgressText(`正在批量解析 (${i + 1}/${files.length})：${files[i].name}`);
          const { file: outFile } = await convertPdfToDocument(files[i], target);
          outputs.push(outFile);
        }
        const zipFile = await packFilesToZip(outputs, `PDF批量转${target.toUpperCase()}.zip`);
        setResultFile(zipFile);
        setInfoNote(`已批量提取 ${outputs.length} 份 PDF 并打包为 ZIP。`);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'PDF 解析转换失败，请检查文件是否加密或为纯图片扫描件。'
      );
    } finally {
      setLoading(false);
      setProgressText(null);
    }
  };

  return (
    <DocumentConverterCard
      accept=".pdf,application/pdf"
      multiple
      fileHint="支持单个或多个可复制文字的 PDF 文档批量导出"
      files={files}
      onFilesChange={(list) => {
        setFiles(list);
        setError(null);
        setResultFile(null);
      }}
      actionLabel={
        files.length > 1
          ? `批量转换 ${files.length} 份 PDF（打包 ZIP）`
          : target === 'docx'
            ? '开始转换为 Word (.docx)'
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
            onChange={(e) => setTarget(e.target.value as 'docx' | 'md' | 'txt')}
          >
            <MenuItem value="docx">Word 文档 (.docx)</MenuItem>
            <MenuItem value="md">Markdown (.md)</MenuItem>
            <MenuItem value="txt">纯文本 (.txt)</MenuItem>
          </Select>
        </FormControl>
      }
    />
  );
}
