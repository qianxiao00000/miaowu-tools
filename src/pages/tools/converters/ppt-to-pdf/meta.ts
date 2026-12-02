import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('converters', {
  path: 'ppt-to-pdf',
  icon: 'mdi:file-powerpoint-box',
  keywords: ['ppt', 'pptx', 'pdf', '幻灯片', '转换'],
  i18n: {
    name: 'converters:pptToPdf.title',
    description: 'converters:pptToPdf.description',
    shortDescription: 'converters:pptToPdf.shortDescription',
    longDescription: 'converters:pptToPdf.longDescription',
    userTypes: ['generalUsers', 'developers']
  },
  component: lazy(() => import('./index'))
});
