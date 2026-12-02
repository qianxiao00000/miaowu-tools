import React, { useState } from 'react';
import { FormControl, Grid, InputLabel, MenuItem, Select } from '@mui/material';
import { ToolComponentProps } from '@tools/defineTool';
import DocumentConverterCard from '@components/DocumentConverterCard';
import { convertDocxToPdf, packFilesToZip } from '@utils/documentEngine';

export default function WordToPdf(_props: ToolComponentProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [pageSize, setPageSize] = useState<'A4' | 'Letter'>('A4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [margin, setMargin] = useState<'none' | 'narrow' | 'normal'>('none');
  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [resultFile, setResultFile] = useState<File | null>(null);

  const handleConvert = async () => {
    if (files.length === 0) return;
    setLoading(true);
    setError(null);
    setInfoNote(null);
    setResultFile(null);
    try {
      if (files.length === 1) {
        setProgressText('正在转换 Word 为矢量 PDF...');
        const { file: pdfFile, engineNote } = await convertDocxToPdf(files[0], {
          pageSize,
          landscape: orientation === 'landscape',
          margin
        });
        setResultFile(pdfFile);
        setInfoNote(engineNote);
      } else {
        const outputs: File[] = [];
        for (let i = 0; i < files.length; i++) {
          setProgressText(`正在批量转换 (${i + 1}/${files.length})：${files[i].name}`);
          const { file: pdfFile } = await convertDocxToPdf(files[i], {
            pageSize,
            landscape: orientation === 'landscape',
            margin
          });
          outputs.push(pdfFile);
        }
        setProgressText('正在打包为 ZIP...');
        const zipFile = await packFilesToZip(outputs, 'Word转PDF批量导出.zip');
        setResultFile(zipFile);
        setInfoNote(`已成功将全部 ${outputs.length} 份 Word 文档转换为 PDF 并打包为 ZIP。`);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Word 转 PDF 失败，请确认文件为标准 .docx 格式。'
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
      fileHint="支持单个或多个 Word (.docx) 文档批量转换"
      files={files}
      onFilesChange={(list) => {
        setFiles(list);
        setError(null);
        setResultFile(null);
      }}
      actionLabel={
        files.length > 1
          ? `批量转换全部 ${files.length} 份 Word 为 PDF（自动打包 ZIP）`
          : '开始转换为 PDF'
      }
      loading={loading}
      progressText={progressText}
      disabled={files.length === 0}
      onConvert={handleConvert}
      error={error}
      infoNote={infoNote}
      resultFile={resultFile}
      optionsSlot={
        <Grid container spacing={1.8}>
          <Grid item xs={12}>
            <FormControl fullWidth size="small">
              <InputLabel>纸张尺寸</InputLabel>
              <Select
                value={pageSize}
                label="纸张尺寸"
                onChange={(e) => setPageSize(e.target.value as 'A4' | 'Letter')}
              >
                <MenuItem value="A4">A4（标准）</MenuItem>
                <MenuItem value="Letter">Letter（信纸）</MenuItem>
              </Select>
            </FormControl>
          </Grid>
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
          <Grid item xs={12}>
            <FormControl fullWidth size="small">
              <InputLabel>额外页边距</InputLabel>
              <Select
                value={margin}
                label="额外页边距"
                onChange={(e) =>
                  setMargin(e.target.value as 'none' | 'narrow' | 'normal')
                }
              >
                <MenuItem value="none">保持原文档边距（推荐）</MenuItem>
                <MenuItem value="narrow">窄边距</MenuItem>
                <MenuItem value="normal">标准边距</MenuItem>
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      }
    />
  );
}
