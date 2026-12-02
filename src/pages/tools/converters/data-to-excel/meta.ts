import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('converters', {
  i18n: {
    name: 'converters:dataToExcel.title',
    description: 'converters:dataToExcel.description',
    shortDescription: 'converters:dataToExcel.shortDescription',
    longDescription: 'converters:dataToExcel.longDescription',
    userTypes: ['generalUsers', 'developers']
  },
  path: 'data-to-excel',
  icon: 'mdi:table-arrow-right',
  alternativeCategories: ['csv', 'json'],
  keywords: ['csv', 'json', 'excel', 'xlsx', '转excel', '表格转换'],
  component: lazy(() => import('./index'))
});
