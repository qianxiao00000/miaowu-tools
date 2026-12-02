import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('string', {
  path: 'clean-text',
  icon: 'mdi:text-box-check-outline',
  keywords: ['排版', '去换行', 'pdf复制', '论文', '文本清洗', '中英文空格'],
  i18n: {
    name: 'string:cleanText.title',
    description: 'string:cleanText.description',
    shortDescription: 'string:cleanText.shortDescription',
    userTypes: ['generalUsers', 'developers']
  },
  component: lazy(() => import('./index'))
});
