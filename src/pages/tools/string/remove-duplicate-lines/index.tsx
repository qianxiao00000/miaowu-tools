import React, { useState } from 'react';
import ToolTextInput from '@components/input/ToolTextInput';
import ToolTextResult from '@components/result/ToolTextResult';
import SimpleRadio from '@components/options/SimpleRadio';
import CheckboxWithDesc from '@components/options/CheckboxWithDesc';
import { ToolComponentProps } from '@tools/defineTool';
import removeDuplicateLines, {
  DuplicateRemovalMode,
  DuplicateRemoverOptions,
  NewlineOption
} from './service';
import ToolContent from '@components/ToolContent';

const initialValues: DuplicateRemoverOptions = {
  mode: 'all',
  newlines: 'filter',
  sortLines: false,
  trimTextLines: false
};

const operationModes = [
  {
    title: '删除所有重复行（保留首次出现）',
    description: '全文范围内相同的行只保留第一条，后续重复行全部剔除。',
    value: 'all' as DuplicateRemovalMode
  },
  {
    title: '仅删除连续相邻的重复行',
    description: '只清理紧挨在一起的重复行（适合清理重复输出的日志）。',
    value: 'consecutive' as DuplicateRemovalMode
  },
  {
    title: '仅保留全文只出现过一次的行',
    description: '只要某一行出现超过一次，就将该行的所有副本一并移除。',
    value: 'unique' as DuplicateRemovalMode
  }
];

const newlineOptions = [
  {
    title: '保留所有空行',
    description: '原样保留文本中的空白行。',
    value: 'preserve' as NewlineOption
  },
  {
    title: '将空行视作普通行去重',
    description: '多个空行也会像普通文本行一样合并去重。',
    value: 'filter' as NewlineOption
  },
  {
    title: '移除所有空行',
    description: '在去重前彻底删除所有空白行。',
    value: 'delete' as NewlineOption
  }
];

export default function RemoveDuplicateLines({ title }: ToolComponentProps) {
  const [input, setInput] = useState<string>('');
  const [result, setResult] = useState<string>('');

  const computeExternal = (
    optionsValues: typeof initialValues,
    inputText: string
  ) => {
    setResult(removeDuplicateLines(inputText, optionsValues));
  };

  return (
    <ToolContent
      title={title}
      input={input}
      inputComponent={
        <ToolTextInput
          title="输入多行文本"
          value={input}
          onChange={setInput}
        />
      }
      resultComponent={
        <ToolTextResult title="去重后的文本" value={result} />
      }
      initialValues={initialValues}
      getGroups={({ values, updateField }) => [
        {
          title: '去重模式',
          component: operationModes.map(({ title: label, description, value }) => (
            <SimpleRadio
              key={value}
              checked={value === values.mode}
              title={label}
              description={description}
              onClick={() => updateField('mode', value)}
            />
          ))
        },
        {
          title: '空行与首尾空格',
          component: [
            ...newlineOptions.map(({ title: label, description, value }) => (
              <SimpleRadio
                key={value}
                checked={value === values.newlines}
                title={label}
                description={description}
                onClick={() => updateField('newlines', value)}
              />
            )),
            <CheckboxWithDesc
              key="trimTextLines"
              checked={values.trimTextLines}
              title="忽略并清除行首行尾空格"
              description="比对去重前先去除每行两端的空格与制表符"
              onChange={(checked) => updateField('trimTextLines', checked)}
            />
          ]
        },
        {
          title: '结果排序',
          component: [
            <CheckboxWithDesc
              key="sortLines"
              checked={values.sortLines}
              title="对去重后的结果自动排序"
              description="去重完成后按字母/字符顺序排列输出行"
              onChange={(checked) => updateField('sortLines', checked)}
            />
          ]
        }
      ]}
      compute={computeExternal}
      setInput={setInput}
    />
  );
}
