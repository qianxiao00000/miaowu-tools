import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('converters', {
  i18n: {
    name: 'converters:markdownToDoc.title',
    description: 'converters:markdownToDoc.description',
    shortDescription: 'converters:markdownToDoc.shortDescription',
    longDescription: 'converters:markdownToDoc.longDescription',
    userTypes: ['generalUsers', 'developers']
  },
  path: 'markdown-to-doc',
  icon: 'mdi:file-document-edit-outline',
  alternativeCategories: ['pdf', 'string'],
  keywords: ['markdown', 'md', 'pdf', 'word', 'docx', 'html', '文档转换'],
  component: lazy(() => import('./index'))
});
