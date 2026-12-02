import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('converters', {
  i18n: {
    name: 'converters:wordToMarkdown.title',
    description: 'converters:wordToMarkdown.description',
    shortDescription: 'converters:wordToMarkdown.shortDescription',
    longDescription: 'converters:wordToMarkdown.longDescription',
    userTypes: ['generalUsers', 'developers']
  },
  path: 'word-to-markdown',
  icon: 'mdi:language-markdown-outline',
  alternativeCategories: ['string'],
  keywords: ['word', 'docx', 'markdown', 'html', 'txt', '文档转换'],
  component: lazy(() => import('./index'))
});
