import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('image-generic', {
  path: 'privacy-mosaic',
  icon: 'mdi:shield-lock-outline',
  keywords: ['打码', '马赛克', '防盗水印', '证件打码', '隐私保护'],
  i18n: {
    name: 'image:privacyMosaic.title',
    description: 'image:privacyMosaic.description',
    shortDescription: 'image:privacyMosaic.shortDescription',
    userTypes: ['generalUsers']
  },
  component: lazy(() => import('./index'))
});
