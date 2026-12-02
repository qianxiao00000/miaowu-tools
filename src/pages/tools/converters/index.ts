import { tool as convertersWordToPdf } from './word-to-pdf/meta';
import { tool as convertersPdfToWord } from './pdf-to-word/meta';
import { tool as convertersPptToPdf } from './ppt-to-pdf/meta';
import { tool as convertersWordToMarkdown } from './word-to-markdown/meta';
import { tool as convertersMarkdownToDoc } from './markdown-to-doc/meta';
import { tool as convertersExcelConverter } from './excel-converter/meta';
import { tool as convertersDataToExcel } from './data-to-excel/meta';
import { tool as convertersHtmlConverter } from './html-converter/meta';
import { tool as convertersTextToDoc } from './text-to-doc/meta';
import { tool as convertersSubtitleConverter } from './subtitle-converter/meta';
import { tool as convertersAudioConverter } from './audio-converter/meta';
import { tool as convertersGifConverter } from './video-to-gif/meta';

export const convertersTools = [
  convertersWordToPdf,
  convertersPdfToWord,
  convertersPptToPdf,
  convertersWordToMarkdown,
  convertersMarkdownToDoc,
  convertersExcelConverter,
  convertersDataToExcel,
  convertersHtmlConverter,
  convertersTextToDoc,
  convertersSubtitleConverter,
  convertersAudioConverter,
  convertersGifConverter
];
