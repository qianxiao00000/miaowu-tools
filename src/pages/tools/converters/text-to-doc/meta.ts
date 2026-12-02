import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('converters', {
  i18n: {
    name: 'converters:textToDoc.title',
    description: 'converters:textToDoc.description',
    shortDescription: 'converters:textToDoc.shortDescription',
    longDescription: 'converters:textToDoc.longDescription',
    userTypes: ['generalUsers', 'developers']
  },
  path: 'text-to-doc',
  icon: 'mdi:file-document-outline',
  alternativeCategories: ['pdf', 'string'],
  keywords: ['txt', 'text', '纯文本', 'pdf', 'word', 'docx', 'txt转pdf', 'txt转word'],
  component: lazy(() => import('./index'))
});
