import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('image-generic', {
  path: 'image-stitch',
  icon: 'mdi:view-day-outline',
  keywords: ['长图拼接', '拼图', '截图合并', '竖向拼图', '横向拼图'],
  i18n: {
    name: 'image:imageStitch.title',
    description: 'image:imageStitch.description',
    shortDescription: 'image:imageStitch.shortDescription',
    userTypes: ['generalUsers']
  },
  component: lazy(() => import('./index'))
});
