import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('time', {
  path: 'batch-rename',
  icon: 'mdi:rename-box-outline',
  keywords: ['批量重命名', '重命名', '文件名', '编号', '前缀'],
  i18n: {
    name: 'time:batchRename.title',
    description: 'time:batchRename.description',
    shortDescription: 'time:batchRename.shortDescription',
    userTypes: ['generalUsers', 'developers']
  },
  component: lazy(() => import('./index'))
});
