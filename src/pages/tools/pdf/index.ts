import { tool as pdfImagesToA4Pdf } from './images-to-a4-pdf/meta';
import { tool as pdfWatermark } from './pdf-watermark/meta';
import { tool as pdfPageOrganizer } from './pdf-page-organizer/meta';
import { tool as pdfPdfToPng } from './pdf-to-png/meta';
import { tool as pdfRotatePdf } from './rotate-pdf/meta';
import { meta as splitPdfMeta } from './split-pdf/meta';
import { meta as mergePdf } from './merge-pdf/meta';
import { DefinedTool } from '@tools/defineTool';
import { tool as compressPdfTool } from './compress-pdf/meta';
import { tool as protectPdfTool } from './protect-pdf/meta';
import { tool as convertToPdf } from './convert-to-pdf/meta';
import { meta as extractImageFromPdf } from './extract-images-from-pdf/meta';

// 已精简移除重型 6MB 的 pdf-editor 与 form-pdf（砍掉 pdfium.wasm）及冷门 pdf-to-epub
export const pdfTools: DefinedTool[] = [
  pdfImagesToA4Pdf,
  pdfWatermark,
  pdfPageOrganizer,
  mergePdf,
  splitPdfMeta,
  compressPdfTool,
  pdfPdfToPng,
  protectPdfTool,
  pdfRotatePdf,
  convertToPdf,
  extractImageFromPdf
];
