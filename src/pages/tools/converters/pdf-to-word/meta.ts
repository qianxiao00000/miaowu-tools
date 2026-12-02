import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('converters', {
  i18n: {
    name: 'converters:pdfToWord.title',
    description: 'converters:pdfToWord.description',
    shortDescription: 'converters:pdfToWord.shortDescription',
    longDescription: 'converters:pdfToWord.longDescription',
    userTypes: ['generalUsers', 'developers']
  },
  path: 'pdf-to-word',
  icon: 'mdi:file-pdf-box',
  alternativeCategories: ['pdf'],
  keywords: ['pdf', 'word', 'docx', 'markdown', 'txt', 'pdf转word', '文档转换'],
  component: lazy(() => import('./index'))
});
