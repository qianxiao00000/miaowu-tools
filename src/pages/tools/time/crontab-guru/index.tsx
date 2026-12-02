import React, { useState } from 'react';
import ToolContent from '@components/ToolContent';
import { ToolComponentProps } from '@tools/defineTool';
import ToolTextInput from '@components/input/ToolTextInput';
import ToolTextResult from '@components/result/ToolTextResult';
import { main } from './service';

const initialValues = {};
type InitialValuesType = typeof initialValues;

export default function CrontabGuru({ title }: ToolComponentProps) {
  const [input, setInput] = useState<string>('35 16 * * 1-5\n*/5 * * * *\n0 9 1 * *');
  const [result, setResult] = useState<string>('');

  const compute = (_values: InitialValuesType, text: string) => {
    setResult(main(text));
  };

  return (
    <ToolContent
      title={title}
      input={input}
      inputComponent={
        <ToolTextInput
          title="输入 Cron 表达式（支持多行）"
          value={input}
          onChange={setInput}
          placeholder="例如：35 16 * * 1-5（每行一条标准 5 段 Cron 表达式）"
        />
      }
      resultComponent={<ToolTextResult title="中文执行说明" value={result} />}
      initialValues={initialValues}
      getGroups={null}
      setInput={setInput}
      compute={compute}
    />
  );
}
