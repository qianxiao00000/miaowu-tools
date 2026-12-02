import React, { useState } from 'react';
import { FormControl, InputLabel, MenuItem, Select } from '@mui/material';
import { ToolComponentProps } from '@tools/defineTool';
import DocumentConverterCard from '@components/DocumentConverterCard';
import { convertDataToExcel, stripExtension } from '@utils/documentEngine';

export default function DataToExcel(_props: ToolComponentProps) {
  const [file, setFile] = useState<File | null>(null);
  const [textInput, setTextInput] = useState<string>('');
  const [sourceType, setSourceType] = useState<'csv' | 'json'>('csv');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [resultFile, setResultFile] = useState<File | null>(null);

  const handleFileChange = async (f: File | null) => {
    setFile(f);
    setError(null);
    setResultFile(null);
    if (f) {
      if (f.name.toLowerCase().endsWith('.json')) {
        setSourceType('json');
      } else {
        setSourceType('csv');
      }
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
      const baseName = file ? stripExtension(file.name) : 'table-export';
      const { file: outFile, rowCount } = convertDataToExcel(
        content,
        sourceType,
        baseName
      );
      setResultFile(outFile);
      setInfoNote(`已生成标准 Excel 工作簿（共 ${rowCount} 行数据，已自动适配列宽）。`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '转换失败，请检查 CSV 或 JSON 数据格式是否正确。'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <DocumentConverterCard
      accept=".csv,.json,.txt,text/csv,application/json"
      fileHint="支持 .csv 或 .json 文件，也可直接粘贴数据内容"
      file={file}
      onFileChange={handleFileChange}
      allowTextInput
      textInput={textInput}
      onTextInputChange={setTextInput}
      textPlaceholder={
        sourceType === 'csv'
          ? '姓名,部门,城市\n小明,设计部,上海\n小红,研发部,北京'
          : '[{"姓名":"小明","部门":"设计部","城市":"上海"}]'
      }
      actionLabel="导出为 Excel (.xlsx)"
      loading={loading}
      disabled={!textInput.trim()}
      onConvert={handleConvert}
      error={error}
      infoNote={infoNote}
      resultFile={resultFile}
      optionsSlot={
        <FormControl fullWidth size="small" sx={{ maxWidth: 320 }}>
          <InputLabel>源数据格式</InputLabel>
          <Select
            value={sourceType}
            label="源数据格式"
            onChange={(e) => setSourceType(e.target.value as 'csv' | 'json')}
          >
            <MenuItem value="csv">CSV 逗号分隔表格</MenuItem>
            <MenuItem value="json">JSON 对象数组</MenuItem>
          </Select>
        </FormControl>
      }
    />
  );
}
