import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('image-generic', {
  path: 'id-photo-helper',
  icon: 'mdi:card-account-details-outline',
  keywords: ['证件照', '一寸照', '二寸照', '换底色', '指定大小压缩', 'kb'],
  i18n: {
    name: 'image:idPhotoHelper.title',
    description: 'image:idPhotoHelper.description',
    shortDescription: 'image:idPhotoHelper.shortDescription',
    userTypes: ['generalUsers']
  },
  component: lazy(() => import('./index'))
});
