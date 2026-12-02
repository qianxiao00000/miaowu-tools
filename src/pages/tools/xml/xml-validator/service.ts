import { InitialValuesType } from './types';
import { XMLValidator } from 'fast-xml-parser';

export function validateXml(
  input: string,
  _options: InitialValuesType
): string {
  if (!input.trim()) return '';
  const result = XMLValidator.validate(input);
  if (result === true) {
    return '✓ XML 语法格式有效';
  } else if (typeof result === 'object' && result.err) {
    return `✗ XML 语法错误：${result.err.msg}（第 ${result.err.line} 行，第 ${result.err.col} 列）`;
  } else {
    return '✗ XML 格式无效';
  }
}
