import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('converters', {
  i18n: {
    name: 'converters:wordToPdf.title',
    description: 'converters:wordToPdf.description',
    shortDescription: 'converters:wordToPdf.shortDescription',
    longDescription: 'converters:wordToPdf.longDescription',
    userTypes: ['generalUsers', 'developers']
  },
  path: 'word-to-pdf',
  icon: 'mdi:file-word-box',
  alternativeCategories: ['pdf'],
  keywords: ['word', 'docx', 'pdf', '转pdf', '文档转换', 'word转pdf'],
  component: lazy(() => import('./index'))
});
