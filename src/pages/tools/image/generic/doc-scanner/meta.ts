import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('image-generic', {
  path: 'doc-scanner',
  icon: 'mdi:scanner',
  keywords: ['扫描件', '文档增强', '去阴影', '纸底漂白', '拍照转pdf'],
  i18n: {
    name: 'image:docScanner.title',
    description: 'image:docScanner.description',
    shortDescription: 'image:docScanner.shortDescription',
    userTypes: ['generalUsers']
  },
  component: lazy(() => import('./index'))
});
