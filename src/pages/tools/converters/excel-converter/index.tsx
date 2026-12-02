import React, { useState } from 'react';
import { FormControl, Grid, InputLabel, MenuItem, Select } from '@mui/material';
import { ToolComponentProps } from '@tools/defineTool';
import DocumentConverterCard from '@components/DocumentConverterCard';
import {
  convertExcelToTarget,
  packFilesToZip,
  readExcelSheetNames
} from '@utils/documentEngine';

export default function ExcelConverter(_props: ToolComponentProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [sheets, setSheets] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [target, setTarget] = useState<'pdf' | 'csv' | 'json' | 'html'>('pdf');
  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [previewText, setPreviewText] = useState<string>('');

  const handleFilesChange = async (list: File[]) => {
    setFiles(list);
    setError(null);
    setResultFile(null);
    setPreviewText('');
    setSheets([]);
    setSelectedSheet('');
    if (list.length === 1) {
      try {
        const names = await readExcelSheetNames(list[0]);
        setSheets(names);
        setSelectedSheet(names[0] || '');
      } catch {
        setError('无法读取该 Excel 文件的工作表，请确认文件未加密且格式正确。');
      }
    }
  };

  const handleConvert = async () => {
    if (files.length === 0) return;
    setLoading(true);
    setError(null);
    setInfoNote(null);
    setResultFile(null);
    setPreviewText('');
    try {
      if (files.length === 1) {
        const { file: outFile, previewText: text } = await convertExcelToTarget(
          files[0],
          selectedSheet || undefined,
          target,
          { landscape: orientation === 'landscape' }
        );
        setResultFile(outFile);
        setPreviewText(target === 'pdf' ? '' : text);
        setInfoNote(
          `工作表「${selectedSheet || '默认表'}」已成功导出为 ${target.toUpperCase()} 格式。`
        );
      } else {
        const outputs: File[] = [];
        for (let i = 0; i < files.length; i++) {
          setProgressText(`正在批量转换 (${i + 1}/${files.length})：${files[i].name}`);
          const { file: outFile } = await convertExcelToTarget(
            files[i],
            undefined,
            target,
            { landscape: orientation === 'landscape' }
          );
          outputs.push(outFile);
        }
        const zipFile = await packFilesToZip(outputs, `Excel批量转${target.toUpperCase()}.zip`);
        setResultFile(zipFile);
        setInfoNote(`已批量转换 ${outputs.length} 份 Excel 表格并打包为 ZIP。`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Excel 转换失败。');
    } finally {
      setLoading(false);
      setProgressText(null);
    }
  };

  return (
    <DocumentConverterCard
      accept=".xlsx,.xls,.ods,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
      multiple
      fileHint="支持单个或多个 Excel (.xlsx / .xls) 批量转换"
      files={files}
      onFilesChange={handleFilesChange}
      actionLabel={
        files.length > 1
          ? `批量转换 ${files.length} 份 Excel 为 ${target.toUpperCase()}（打包 ZIP）`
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
        <Grid container spacing={1.8}>
          <Grid item xs={12}>
            <FormControl fullWidth size="small">
              <InputLabel>目标格式</InputLabel>
              <Select
                value={target}
                label="目标格式"
                onChange={(e) =>
                  setTarget(e.target.value as 'pdf' | 'csv' | 'json' | 'html')
                }
              >
                <MenuItem value="pdf">矢量 PDF (.pdf)</MenuItem>
                <MenuItem value="csv">CSV 表格 (.csv)</MenuItem>
                <MenuItem value="json">JSON 数据 (.json)</MenuItem>
                <MenuItem value="html">网页表格 (.html)</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          {files.length === 1 && sheets.length > 0 && (
            <Grid item xs={12}>
              <FormControl fullWidth size="small">
                <InputLabel>选择工作表</InputLabel>
                <Select
                  value={selectedSheet}
                  label="选择工作表"
                  onChange={(e) => setSelectedSheet(e.target.value)}
                >
                  {sheets.map((name) => (
                    <MenuItem key={name} value={name}>
                      {name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}
          {target === 'pdf' && (
            <Grid item xs={12}>
              <FormControl fullWidth size="small">
                <InputLabel>PDF 方向</InputLabel>
                <Select
                  value={orientation}
                  label="PDF 方向"
                  onChange={(e) =>
                    setOrientation(e.target.value as 'landscape' | 'portrait')
                  }
                >
                  <MenuItem value="landscape">横向（宽表格推荐）</MenuItem>
                  <MenuItem value="portrait">纵向</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          )}
        </Grid>
      }
    />
  );
}
