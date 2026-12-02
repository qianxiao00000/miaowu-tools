import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';
import type { FullI18nKey } from '../../../../i18n';

export const tool = defineTool('pdf', {
  path: 'pdf-watermark',
  icon: 'mdi:watermark',
  keywords: ['pdf水印', '防盗水印', '加水印', 'pdf'],
  i18n: {
    name: 'pdf:pdfWatermark.title' as FullI18nKey,
    description: 'pdf:pdfWatermark.description' as FullI18nKey,
    shortDescription: 'pdf:pdfWatermark.shortDescription' as FullI18nKey,
    userTypes: ['generalUsers']
  },
  component: lazy(() => import('./index'))
});

export const meta = tool;
