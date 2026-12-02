import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';
import type { FullI18nKey } from '../../../../i18n';

export const tool = defineTool('pdf', {
  path: 'images-to-a4-pdf',
  icon: 'mdi:file-image-plus-outline',
  keywords: ['多图转pdf', '发票合并', '图片合并pdf', 'a4', 'pdf'],
  i18n: {
    name: 'pdf:imagesToA4Pdf.title' as FullI18nKey,
    description: 'pdf:imagesToA4Pdf.description' as FullI18nKey,
    shortDescription: 'pdf:imagesToA4Pdf.shortDescription' as FullI18nKey,
    userTypes: ['generalUsers']
  },
  component: lazy(() => import('./index'))
});

export const meta = tool;
