import React, { useState } from 'react';
import { FormControl, Grid, InputLabel, MenuItem, Select } from '@mui/material';
import DocumentConverterCard from '@components/DocumentConverterCard';
import { convertPptxToTarget, packFilesToZip } from '@utils/documentEngine';

type PptTarget = 'pdf' | 'md' | 'txt';

const TARGET_LABEL: Record<PptTarget, string> = {
  pdf: '矢量 PDF',
  md: 'Markdown',
  txt: '纯文本 TXT'
};

export default function PptToPdf() {
  const [files, setFiles] = useState<File[]>([]);
  const [target, setTarget] = useState<PptTarget>('pdf');
  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>(
    'landscape'
  );
  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [previewText, setPreviewText] = useState<string>('');

  const handleFilesChange = (nextFiles: File[]) => {
    setFiles(nextFiles);
    setError(null);
    setInfoNote(null);
    setResultFile(null);
    setPreviewText('');
  };

  const handleConvert = async () => {
    if (files.length === 0) return;
    setLoading(true);
    setProgressText(null);
    setError(null);
    setInfoNote(null);
    setResultFile(null);
    setPreviewText('');

    try {
      if (files.length === 1) {
        setProgressText(`正在解析并转换：${files[0].name}...`);
        const {
          file: outFile,
          previewText: text,
          slideCount
        } = await convertPptxToTarget(files[0], target, {
          landscape: orientation === 'landscape'
        });
        setResultFile(outFile);
        setPreviewText(text);
        setInfoNote(
          `共提取 ${slideCount} 页幻灯片，已成功转换为 ${TARGET_LABEL[target]} 文件。`
        );
      } else {
        const convertedFiles: File[] = [];
        const previewBlocks: string[] = [];
        let totalSlides = 0;

        for (let i = 0; i < files.length; i++) {
          const current = files[i];
          setProgressText(
            `正在批量处理（${i + 1} / ${files.length}）：${current.name}`
          );
          const {
            file: outFile,
            previewText: text,
            slideCount
          } = await convertPptxToTarget(current, target, {
            landscape: orientation === 'landscape'
          });
          convertedFiles.push(outFile);
          totalSlides += slideCount;
          previewBlocks.push(
            `【${i + 1}. ${current.name}（共 ${slideCount} 页）】\n${text}`
          );
        }

        setProgressText('正在打包为 ZIP 文件...');
        const zipFile = await packFilesToZip(
          convertedFiles,
          `ppt-转换合集-${target}.zip`
        );
        setResultFile(zipFile);
        setPreviewText(previewBlocks.join('\n\n====================\n\n'));
        setInfoNote(
          `已完成 ${files.length} 个幻灯片文件的批量转换（累计 ${totalSlides} 页），已自动打包为 ZIP。`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '幻灯片转换失败，请确认上传的是标准 .pptx 文件。'
      );
    } finally {
      setLoading(false);
      setProgressText(null);
    }
  };

  const actionLabel =
    files.length > 1
      ? `批量转换为 ${TARGET_LABEL[target]}（打包 ZIP）`
      : `开始转换为 ${TARGET_LABEL[target]}`;

  return (
    <DocumentConverterCard
      accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
      multiple
      fileHint="支持 PowerPoint (.pptx) 幻灯片文件，可多选批量转换"
      files={files}
      onFilesChange={handleFilesChange}
      actionLabel={actionLabel}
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
                onChange={(e) => setTarget(e.target.value as PptTarget)}
              >
                <MenuItem value="pdf">矢量 PDF (.pdf)</MenuItem>
                <MenuItem value="md">Markdown 文档 (.md)</MenuItem>
                <MenuItem value="txt">纯文本讲稿 (.txt)</MenuItem>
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
                    setOrientation(e.target.value as 'landscape' | 'portrait')
                  }
                >
                  <MenuItem value="landscape">横向（幻灯片推荐）</MenuItem>
                  <MenuItem value="portrait">纵向（A4 讲义排版）</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          )}
        </Grid>
      }
    />
  );
}
