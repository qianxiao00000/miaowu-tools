import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';
import type { FullI18nKey } from '../../../../i18n';

export const tool = defineTool('pdf', {
  path: 'pdf-page-organizer',
  icon: 'mdi:file-document-multiple-outline',
  keywords: ['pdf删页', 'pdf排序', '删除空白页', 'pdf旋转', '页面重排'],
  i18n: {
    name: 'pdf:pdfPageOrganizer.title' as FullI18nKey,
    description: 'pdf:pdfPageOrganizer.description' as FullI18nKey,
    shortDescription: 'pdf:pdfPageOrganizer.shortDescription' as FullI18nKey,
    userTypes: ['generalUsers']
  },
  component: lazy(() => import('./index'))
});

export const meta = tool;
