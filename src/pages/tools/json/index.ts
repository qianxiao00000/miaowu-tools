import { tool as jsonPrettify } from './prettify/meta';
import { tool as jsonMinify } from './minify/meta';
import { tool as validateJson } from './validateJson/meta';
import { tool as jsonToXml } from './json-to-xml/meta';
import { tool as jsonComparison } from './json-comparison/meta';
import { tool as sortJson } from './sort/meta';
import { tool as jsonToCsv } from './json-to-csv/meta';

// 已精简移除冷门项：escape-json, stringify
export const jsonTools = [
  jsonPrettify,
  jsonMinify,
  validateJson,
  jsonComparison,
  jsonToCsv,
  jsonToXml,
  sortJson
];
