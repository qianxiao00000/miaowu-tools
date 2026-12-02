import { Box } from '@mui/material';
import React, { useContext, useState } from 'react';
import * as Yup from 'yup';
import ToolImageInput from '@components/input/ToolImageInput';
import ToolTextResult from '@components/result/ToolTextResult';
import { GetGroupsType } from '@components/options/ToolOptions';
import ToolContent from '@components/ToolContent';
import { ToolComponentProps } from '@tools/defineTool';
import SelectWithDesc from '@components/options/SelectWithDesc';
import CheckboxWithDesc from '@components/options/CheckboxWithDesc';
import { extractTextFromImage, getAvailableLanguages } from './service';
import { InitialValuesType } from './types';
import { CustomSnackBarContext } from '../../../../../contexts/CustomSnackBarContext';

const initialValues: InitialValuesType = {
  language: 'chi_sim+eng',
  detectParagraphs: true
};

const validationSchema = Yup.object({
  language: Yup.string().required('请选择识别语言')
});

export default function ImageToText({ title }: ToolComponentProps) {
  const [input, setInput] = useState<File | null>(null);
  const [result, setResult] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const { showSnackBar } = useContext(CustomSnackBarContext);

  const compute = async (optionsValues: InitialValuesType, file: any) => {
    if (!file) return;
    setIsProcessing(true);
    try {
      const extractedText = await extractTextFromImage(file, optionsValues);
      setResult(extractedText);
    } catch (err: any) {
      showSnackBar(err.message || '图片文字识别失败，请重试', 'error');
      setResult('');
    } finally {
      setIsProcessing(false);
    }
  };

  const getGroups: GetGroupsType<InitialValuesType> = ({
    values,
    updateField
  }) => [
    {
      title: 'OCR 识别设置',
      component: (
        <Box>
          <SelectWithDesc
            selected={values.language}
            onChange={(val) => updateField('language', val)}
            description="选择图片中的主要语种可显著提高识别准确率"
            options={getAvailableLanguages()}
          />
          <CheckboxWithDesc
            checked={values.detectParagraphs}
            onChange={(value) => updateField('detectParagraphs', value)}
            description="尽量保留原图中的自然段落与换行排版"
            title="保留段落结构"
          />
        </Box>
      )
    }
  ];

  return (
    <ToolContent
      title={title}
      initialValues={initialValues}
      getGroups={getGroups}
      compute={compute}
      input={input}
      validationSchema={validationSchema}
      inputComponent={
        <ToolImageInput
          value={input}
          onChange={setInput}
          accept={['image/jpeg', 'image/png', 'image/webp']}
          title="选择待识别图片"
        />
      }
      resultComponent={
        <ToolTextResult
          title="识别提取的文字"
          value={result}
          loading={isProcessing}
        />
      }
    />
  );
}
