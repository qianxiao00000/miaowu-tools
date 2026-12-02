import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('converters', {
  i18n: {
    name: 'converters:htmlConverter.title',
    description: 'converters:htmlConverter.description',
    shortDescription: 'converters:htmlConverter.shortDescription',
    longDescription: 'converters:htmlConverter.longDescription',
    userTypes: ['generalUsers', 'developers']
  },
  path: 'html-converter',
  icon: 'mdi:language-html5',
  alternativeCategories: ['pdf', 'string'],
  keywords: ['html', '网页', 'pdf', 'word', 'docx', 'markdown', '网页转pdf'],
  component: lazy(() => import('./index'))
});
