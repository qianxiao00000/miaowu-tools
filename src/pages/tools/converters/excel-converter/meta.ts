import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('converters', {
  i18n: {
    name: 'converters:excelConverter.title',
    description: 'converters:excelConverter.description',
    shortDescription: 'converters:excelConverter.shortDescription',
    longDescription: 'converters:excelConverter.longDescription',
    userTypes: ['generalUsers', 'developers']
  },
  path: 'excel-converter',
  icon: 'mdi:file-excel-box',
  alternativeCategories: ['csv', 'pdf'],
  keywords: ['excel', 'xlsx', 'xls', 'pdf', 'csv', 'json', 'html', '表格转换'],
  component: lazy(() => import('./index'))
});
