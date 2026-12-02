import { InitialValuesType } from './types';
import { XMLParser, XMLBuilder, XMLValidator } from 'fast-xml-parser';

export function beautifyXml(input: string, options: InitialValuesType): string {
  if (!input.trim()) return '';
  const valid = XMLValidator.validate(input);
  if (valid !== true) {
    if (typeof valid === 'object' && valid.err) {
      return `XML 语法错误：${valid.err.msg}（第 ${valid.err.line} 行，第 ${valid.err.col} 列）`;
    }
    return 'XML 格式无效';
  }

  const { preserveAttributes } = options;
  try {
    const parser = new XMLParser({ ignoreAttributes: !preserveAttributes });
    const obj = parser.parse(input);
    const builder = new XMLBuilder({
      format: true,
      indentBy: '  ',
      ignoreAttributes: !preserveAttributes
    });
    return builder.build(obj);
  } catch (e: any) {
    return `XML 解析失败：${e.message}`;
  }
}
