import { defineTool } from '@tools/defineTool';
import { lazy } from 'react';

export const tool = defineTool('converters', {
  path: 'subtitle-converter',
  icon: 'mdi:subtitles-outline',
  keywords: ['字幕', 'srt', 'vtt', 'ass', '纯文本', '时间轴'],
  i18n: {
    name: 'converters:subtitleConverter.title',
    description: 'converters:subtitleConverter.description',
    shortDescription: 'converters:subtitleConverter.shortDescription',
    longDescription: 'converters:subtitleConverter.longDescription',
    userTypes: ['generalUsers', 'developers']
  },
  component: lazy(() => import('./index'))
});
