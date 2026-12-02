import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('image-generic', {
  path: 'image-converter',
  icon: 'mdi:image-sync-outline',
  keywords: ['图片格式转换', 'jpg', 'png', 'webp', 'bmp', 'ico', '批量转换'],
  i18n: {
    name: 'image:imageConverter.title',
    description: 'image:imageConverter.description',
    shortDescription: 'image:imageConverter.shortDescription',
    userTypes: ['generalUsers']
  },
  component: lazy(() => import('./index'))
});
