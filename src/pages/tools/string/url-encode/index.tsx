import { Box } from '@mui/material';
import { useState } from 'react';
import ToolTextResult from '@components/result/ToolTextResult';
import { GetGroupsType } from '@components/options/ToolOptions';
import { encodeString } from './service';
import ToolTextInput from '@components/input/ToolTextInput';
import ToolContent from '@components/ToolContent';
import { ToolComponentProps } from '@tools/defineTool';
import CheckboxWithDesc from '@components/options/CheckboxWithDesc';
import SimpleRadio from '@components/options/SimpleRadio';

type UrlCodecOptions = {
  mode: 'encode' | 'decode';
  nonSpecialChar: boolean;
  plusAsSpace: boolean;
};

const initialValues: UrlCodecOptions = {
  mode: 'encode',
  nonSpecialChar: false,
  plusAsSpace: true
};

function decodeUrlSafe(text: string, plusAsSpace: boolean): string {
  if (!text) return '';
  try {
    const normalized = plusAsSpace ? text.replace(/\+/g, '%20') : text;
    return decodeURIComponent(normalized);
  } catch {
    // 遇到不完整百分号序列时逐段容错解码
    return text.replace(/%[0-9A-Fa-f]{2}/g, (seq) => {
      try {
        return decodeURIComponent(seq);
      } catch {
        return seq;
      }
    });
  }
}

export default function EncodeString({ title }: ToolComponentProps) {
  const [input, setInput] = useState<string>('');
  const [result, setResult] = useState<string>('');

  function compute(values: UrlCodecOptions, text: string) {
    if (!text) {
      setResult('');
      return;
    }
    if (values.mode === 'encode') {
      setResult(encodeString(text, { nonSpecialChar: values.nonSpecialChar }));
    } else {
      setResult(decodeUrlSafe(text, values.plusAsSpace));
    }
  }

  const getGroups: GetGroupsType<UrlCodecOptions> = ({
    values,
    updateField
  }) => [
    {
      title: '转换方向',
      component: (
        <Box>
          <SimpleRadio
            onClick={() => updateField('mode', 'encode')}
            checked={values.mode === 'encode'}
            title="URL 编码（文本 → %XX）"
          />
          <SimpleRadio
            onClick={() => updateField('mode', 'decode')}
            checked={values.mode === 'decode'}
            title="URL 解码（%XX → 可读文本）"
          />
        </Box>
      )
    },
    {
      title: '细节选项',
      component:
        values.mode === 'encode' ? (
          <CheckboxWithDesc
            checked={values.nonSpecialChar}
            onChange={(value) => updateField('nonSpecialChar', value)}
            title="编码全部字符"
            description="将普通英文字母与数字也一并转为 %XX 十六进制编码"
          />
        ) : (
          <CheckboxWithDesc
            checked={values.plusAsSpace}
            onChange={(value) => updateField('plusAsSpace', value)}
            title="将加号 (+) 还原为空格"
            description="解析查询参数（application/x-www-form-urlencoded）时推荐开启"
          />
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
      setInput={setInput}
      inputComponent={
        <ToolTextInput
          title="输入链接或文本"
          value={input}
          onChange={setInput}
          placeholder="粘贴需要编码或解码的 URL / 查询参数..."
        />
      }
      resultComponent={<ToolTextResult title="转换结果" value={result} />}
    />
  );
}
