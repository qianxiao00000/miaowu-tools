import JSZip from 'jszip';
import { renderAsync } from 'docx-preview';
import mammoth from 'mammoth';
import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun
} from 'docx';
import * as XLSX from 'xlsx';
import { marked } from 'marked';
import TurndownService from 'turndown';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export interface PdfExportOptions {
  pageSize?: 'A4' | 'Letter';
  landscape?: boolean;
  margin?: 'none' | 'narrow' | 'normal';
  preferCSSPageSize?: boolean;
}

declare global {
  interface Window {
    miaowuDoc?: {
      htmlToPdf: (
        html: string,
        options?: PdfExportOptions
      ) => Promise<Uint8Array>;
    };
  }
}

export function stripExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx > 0 ? filename.slice(0, idx) : filename || 'document';
}

export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const DEFAULT_PRINT_CSS = `
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #1f2328;
    font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", "SimSun", sans-serif;
    font-size: 14px;
    line-height: 1.75;
    word-break: break-word;
  }
  .doc-container {
    max-width: 100%;
    margin: 0 auto;
    padding: 6px 4px;
  }
  h1, h2, h3, h4, h5, h6 {
    color: #111827;
    margin: 1.1em 0 0.55em;
    line-height: 1.35;
    page-break-after: avoid;
  }
  h1 { font-size: 24px; border-bottom: 1.5px solid #e5e7eb; padding-bottom: 6px; }
  h2 { font-size: 20px; border-bottom: 1px solid #f0f0f0; padding-bottom: 4px; }
  h3 { font-size: 17px; }
  p { margin: 0.6em 0; }
  ul, ol { padding-left: 1.8em; margin: 0.5em 0; }
  blockquote {
    margin: 0.8em 0;
    padding: 8px 14px;
    border-left: 4px solid #5ca83e;
    background: #f7faf4;
    color: #374151;
  }
  pre {
    background: #f6f8fa;
    border: 1px solid #e5e7eb;
    border-radius: 6px;
    padding: 12px 14px;
    overflow-x: auto;
    font-family: Consolas, "Courier New", monospace;
    font-size: 12.5px;
    line-height: 1.55;
    white-space: pre-wrap;
  }
  code {
    background: #f3f4f6;
    padding: 1px 5px;
    border-radius: 4px;
    font-family: Consolas, "Courier New", monospace;
    font-size: 0.92em;
  }
  pre code { background: transparent; padding: 0; }
  table {
    border-collapse: collapse;
    width: 100%;
    margin: 12px 0;
    font-size: 13px;
  }
  th, td {
    border: 1px solid #d1d5db;
    padding: 7px 10px;
    text-align: left;
    vertical-align: top;
  }
  th {
    background: #f3f7ef;
    font-weight: 700;
  }
  tr:nth-child(even) td {
    background: #fafcf8;
  }
  img {
    max-width: 100%;
    height: auto;
  }
`;

export function wrapPrintableHtml(
  bodyHtml: string,
  extraCss = '',
  title = '喵呜工具导出文档'
): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>${DEFAULT_PRINT_CSS}\n${extraCss}</style>
</head>
<body>
  <div class="doc-container">${bodyHtml}</div>
</body>
</html>`;
}

export async function htmlToPdfFile(
  fullHtml: string,
  outputName: string,
  options: PdfExportOptions = {}
): Promise<File> {
  if (!window.miaowuDoc?.htmlToPdf) {
    throw new Error('当前环境未检测到喵呜桌面端 PDF 渲染引擎，请在「喵呜工具」桌面应用中使用此功能。');
  }
  const bytes = await window.miaowuDoc.htmlToPdf(fullHtml, options);
  const copy = new Uint8Array(bytes);
  return new File([copy.buffer], outputName, { type: 'application/pdf' });
}

async function inlineBlobImages(container: HTMLElement): Promise<void> {
  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute('src');
      if (!src || !src.startsWith('blob:')) return;
      try {
        const res = await fetch(src);
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        if (dataUrl) img.setAttribute('src', dataUrl);
      } catch {
        // 忽略单张图片转内联失败
      }
    })
  );
}

/**
 * 1. Word (.docx) -> PDF（优先 docx-preview 高保真排版，异常自动回退 mammoth）
 */
export async function convertDocxToPdf(
  file: File,
  options: PdfExportOptions = {}
): Promise<{ file: File; engineNote: string }> {
  const arrayBuffer = await file.arrayBuffer();
  const baseName = stripExtension(file.name);

  try {
    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-99999px';
    host.style.top = '0';
    host.style.width = '900px';
    host.style.visibility = 'hidden';
    const bodyEl = document.createElement('div');
    const styleEl = document.createElement('div');
    host.appendChild(styleEl);
    host.appendChild(bodyEl);
    document.body.appendChild(host);

    try {
      await renderAsync(arrayBuffer, bodyEl, styleEl, {
        className: 'docx-render',
        inWrapper: true,
        ignoreWidth: false,
        ignoreHeight: false,
        ignoreFonts: false,
        breakPages: true,
        useBase64URL: true
      });
      await inlineBlobImages(bodyEl);

      const collectedStyles = Array.from(styleEl.querySelectorAll('style'))
        .map((s) => s.textContent || '')
        .join('\n');

      const fullHtml = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(baseName)}</title>
  <style>
    html, body { margin: 0; padding: 0; background: #fff !important; }
    .docx-render-wrapper { background: #fff !important; padding: 0 !important; display: block !important; }
    .docx-render-wrapper > section.docx-render {
      box-shadow: none !important;
      margin: 0 auto !important;
      page-break-after: always;
    }
    .docx-render-wrapper > section.docx-render:last-child {
      page-break-after: auto;
    }
    ${collectedStyles}
  </style>
</head>
<body>${bodyEl.innerHTML}</body>
</html>`;

      const pdfFile = await htmlToPdfFile(fullHtml, `${baseName}.pdf`, {
        ...options,
        margin: options.margin ?? 'none',
        preferCSSPageSize: true
      });
      return {
        file: pdfFile,
        engineNote: '已通过高保真排版引擎导出矢量 PDF（支持文字选中与复制）。'
      };
    } finally {
      document.body.removeChild(host);
    }
  } catch {
    const res = await mammoth.convertToHtml({ arrayBuffer });
    const fullHtml = wrapPrintableHtml(res.value, '', baseName);
    const pdfFile = await htmlToPdfFile(fullHtml, `${baseName}.pdf`, options);
    return {
      file: pdfFile,
      engineNote: '已通过兼容排版引擎导出矢量 PDF。'
    };
  }
}

/**
 * 2. Word (.docx) -> Markdown / HTML / TXT
 */
export async function convertDocxToTextFormat(
  file: File,
  target: 'md' | 'html' | 'txt'
): Promise<{ file: File; previewText: string }> {
  const arrayBuffer = await file.arrayBuffer();
  const baseName = stripExtension(file.name);

  if (target === 'txt') {
    const res = await mammoth.extractRawText({ arrayBuffer });
    const text = res.value.trim();
    return {
      previewText: text,
      file: new File([text], `${baseName}.txt`, {
        type: 'text/plain;charset=utf-8'
      })
    };
  }

  const htmlRes = await mammoth.convertToHtml({ arrayBuffer });
  if (target === 'html') {
    const fullHtml = wrapPrintableHtml(htmlRes.value, '', baseName);
    return {
      previewText: fullHtml,
      file: new File([fullHtml], `${baseName}.html`, {
        type: 'text/html;charset=utf-8'
      })
    };
  }

  const turndown = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced'
  });
  const md = turndown.turndown(htmlRes.value).trim();
  return {
    previewText: md,
    file: new File([md], `${baseName}.md`, {
      type: 'text/markdown;charset=utf-8'
    })
  };
}

/**
 * 将纯文本/简单 Markdown 结构打包为标准可编辑 .docx
 */
async function buildDocxFromLines(
  lines: string[],
  outputName: string,
  fontSizeHalfPt = 22
): Promise<File> {
  const paragraphs: Paragraph[] = lines.map((rawLine) => {
    const line = rawLine.replace(/\r$/, '');
    if (line.startsWith('### ')) {
      return new Paragraph({
        text: line.slice(4),
        heading: HeadingLevel.HEADING_3,
        spacing: { before: 160, after: 80 }
      });
    }
    if (line.startsWith('## ')) {
      return new Paragraph({
        text: line.slice(3),
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 200, after: 100 }
      });
    }
    if (line.startsWith('# ')) {
      return new Paragraph({
        text: line.slice(2),
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 240, after: 120 }
      });
    }
    if (line.trim() === '') {
      return new Paragraph({ text: '', spacing: { after: 100 } });
    }
    return new Paragraph({
      spacing: { after: 120, line: 340 },
      children: [
        new TextRun({
          text: line,
          font: 'Microsoft YaHei',
          size: fontSizeHalfPt
        })
      ]
    });
  });

  const doc = new Document({
    sections: [{ children: paragraphs.length ? paragraphs : [new Paragraph('')] }]
  });
  const blob = await Packer.toBlob(doc);
  return new File([blob], outputName, {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
}

/**
 * 3. PDF -> Word (.docx) / Markdown (.md) / TXT (.txt)
 */
export async function convertPdfToDocument(
  file: File,
  target: 'docx' | 'md' | 'txt'
): Promise<{ file: File; previewText: string; pageCount: number }> {
  const arrayBuffer = await file.arrayBuffer();
  const baseName = stripExtension(file.name);
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const pageCount = pdf.numPages;

  const pageBlocks: string[] = [];
  for (let p = 1; p <= pageCount; p++) {
    const page = await pdf.getPage(p);
    const textContent = await page.getTextContent();
    const linesMap = new Map<number, { x: number; text: string }[]>();

    for (const item of textContent.items as Array<{
      str?: string;
      transform?: number[];
    }>) {
      if (!item.str) continue;
      const y = item.transform ? Math.round(item.transform[5] / 4) * 4 : 0;
      const x = item.transform ? item.transform[4] : 0;
      const bucket = linesMap.get(y) || [];
      bucket.push({ x, text: item.str });
      linesMap.set(y, bucket);
    }

    const sortedYs = Array.from(linesMap.keys()).sort((a, b) => b - a);
    const pageLines = sortedYs
      .map((y) => {
        const chunks = linesMap.get(y)!.sort((a, b) => a.x - b.x);
        return chunks.map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim();
      })
      .filter(Boolean);

    if (target === 'md') {
      pageBlocks.push(`## 第 ${p} 页\n\n${pageLines.join('\n\n')}`);
    } else {
      pageBlocks.push(pageLines.join('\n'));
    }
  }

  const combinedText = pageBlocks.join('\n\n').trim();
  if (!combinedText) {
    throw new Error(
      '未能从该 PDF 提取到可编辑文字（可能是纯图片扫描件 PDF）。'
    );
  }

  if (target === 'txt') {
    return {
      pageCount,
      previewText: combinedText,
      file: new File([combinedText], `${baseName}.txt`, {
        type: 'text/plain;charset=utf-8'
      })
    };
  }

  if (target === 'md') {
    return {
      pageCount,
      previewText: combinedText,
      file: new File([combinedText], `${baseName}.md`, {
        type: 'text/markdown;charset=utf-8'
      })
    };
  }

  const docxFile = await buildDocxFromLines(
    combinedText.split('\n'),
    `${baseName}.docx`
  );
  return {
    pageCount,
    previewText: combinedText,
    file: docxFile
  };
}

/**
 * 4. Markdown -> PDF / Word (.docx) / HTML
 */
export async function convertMarkdownToTarget(
  markdown: string,
  baseName: string,
  target: 'pdf' | 'docx' | 'html',
  pdfOptions: PdfExportOptions = {}
): Promise<{ file: File; previewHtml: string }> {
  const renderedHtml = await marked.parse(markdown || '');
  const fullHtml = wrapPrintableHtml(renderedHtml, '', baseName);

  if (target === 'html') {
    return {
      previewHtml: renderedHtml,
      file: new File([fullHtml], `${baseName}.html`, {
        type: 'text/html;charset=utf-8'
      })
    };
  }

  if (target === 'pdf') {
    const pdfFile = await htmlToPdfFile(fullHtml, `${baseName}.pdf`, pdfOptions);
    return { previewHtml: renderedHtml, file: pdfFile };
  }

  const docxFile = await buildDocxFromLines(
    markdown.split('\n'),
    `${baseName}.docx`
  );
  return { previewHtml: renderedHtml, file: docxFile };
}

/**
 * 5. Excel (.xlsx/.xls) -> 获取工作表列表 & 转 PDF / CSV / JSON / HTML
 */
export async function readExcelSheetNames(file: File): Promise<string[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  return wb.SheetNames;
}

export async function convertExcelToTarget(
  file: File,
  sheetName: string | undefined,
  target: 'pdf' | 'csv' | 'json' | 'html',
  pdfOptions: PdfExportOptions = {}
): Promise<{ file: File; previewText: string }> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const chosenSheet = sheetName && wb.Sheets[sheetName] ? sheetName : wb.SheetNames[0];
  if (!chosenSheet) {
    throw new Error('未在该 Excel 文件中检测到有效工作表。');
  }
  const ws = wb.Sheets[chosenSheet];
  const baseName = stripExtension(file.name);

  if (target === 'csv') {
    const csv = '\uFEFF' + XLSX.utils.sheet_to_csv(ws);
    return {
      previewText: csv.replace(/^\uFEFF/, ''),
      file: new File([csv], `${baseName}.csv`, {
        type: 'text/csv;charset=utf-8'
      })
    };
  }

  if (target === 'json') {
    const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
    const json = JSON.stringify(rows, null, 2);
    return {
      previewText: json,
      file: new File([json], `${baseName}.json`, {
        type: 'application/json;charset=utf-8'
      })
    };
  }

  const tableHtml = XLSX.utils.sheet_to_html(ws, { editable: false });
  const excelCss = `
    table { font-size: 12px; width: 100%; border-collapse: collapse; }
    td, th { border: 1px solid #cbd5e1; padding: 6px 8px; white-space: pre-wrap; }
    tr:first-child td { background: #edf7e3; font-weight: 700; }
  `;
  const fullHtml = wrapPrintableHtml(
    `<h2 style="margin-top:0">${escapeHtml(chosenSheet)}</h2>${tableHtml}`,
    excelCss,
    `${baseName} - ${chosenSheet}`
  );

  if (target === 'html') {
    return {
      previewText: fullHtml,
      file: new File([fullHtml], `${baseName}.html`, {
        type: 'text/html;charset=utf-8'
      })
    };
  }

  const pdfFile = await htmlToPdfFile(fullHtml, `${baseName}.pdf`, {
    landscape: true,
    margin: 'narrow',
    ...pdfOptions
  });
  return {
    previewText: `已将工作表「${chosenSheet}」导出为矢量 PDF。`,
    file: pdfFile
  };
}

/**
 * 6. CSV / JSON -> Excel (.xlsx)
 */
export function convertDataToExcel(
  content: string,
  sourceType: 'csv' | 'json',
  baseName: string
): { file: File; rowCount: number } {
  const wb = XLSX.utils.book_new();
  let ws: XLSX.WorkSheet;
  let rowCount = 0;

  if (sourceType === 'csv') {
    const tempWb = XLSX.read(content, { type: 'string' });
    const first = tempWb.SheetNames[0];
    ws = tempWb.Sheets[first];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1 }) as unknown[][];
    rowCount = rows.length;
  } else {
    const parsed = JSON.parse(content);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    if (!arr.length || typeof arr[0] !== 'object') {
      throw new Error('JSON 数据需为对象数组（例如 [{"姓名":"张三","年龄":25}]）。');
    }
    rowCount = arr.length;
    ws = XLSX.utils.json_to_sheet(arr);
  }

  // 自动适配列宽
  const rows2d = XLSX.utils.sheet_to_json(ws, { header: 1 }) as unknown[][];
  const colWidths: { wch: number }[] = [];
  for (const row of rows2d.slice(0, 200)) {
    row.forEach((cell, idx) => {
      const len = String(cell ?? '').length;
      const estimated = Math.min(48, Math.max(10, Math.ceil(len * 1.4) + 2));
      if (!colWidths[idx] || colWidths[idx].wch < estimated) {
        colWidths[idx] = { wch: estimated };
      }
    });
  }
  ws['!cols'] = colWidths;

  XLSX.utils.book_append_sheet(wb, ws, '数据表');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const file = new File([out], `${baseName}.xlsx`, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  return { file, rowCount };
}

/**
 * 7. HTML -> PDF / Word (.docx) / Markdown
 */
export async function convertHtmlToTarget(
  htmlInput: string,
  baseName: string,
  target: 'pdf' | 'docx' | 'md',
  pdfOptions: PdfExportOptions = {}
): Promise<{ file: File; previewText: string }> {
  const isFullDoc = /<html[\s>]/i.test(htmlInput);
  const fullHtml = isFullDoc
    ? htmlInput
    : wrapPrintableHtml(htmlInput, '', baseName);

  if (target === 'pdf') {
    const pdfFile = await htmlToPdfFile(fullHtml, `${baseName}.pdf`, pdfOptions);
    return {
      file: pdfFile,
      previewText: 'HTML 已成功导出为高清矢量 PDF。'
    };
  }

  const turndown = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced'
  });
  const md = turndown.turndown(htmlInput).trim();

  if (target === 'md') {
    return {
      previewText: md,
      file: new File([md], `${baseName}.md`, {
        type: 'text/markdown;charset=utf-8'
      })
    };
  }

  const docxFile = await buildDocxFromLines(
    md.split('\n'),
    `${baseName}.docx`
  );
  return { previewText: md, file: docxFile };
}

/**
 * 8. TXT -> PDF / Word (.docx)
 */
export async function convertTextToTarget(
  text: string,
  baseName: string,
  target: 'pdf' | 'docx',
  options: {
    fontSize?: number;
    lineHeight?: number;
    landscape?: boolean;
  } = {}
): Promise<{ file: File }> {
  const fontSize = options.fontSize ?? 14;
  const lineHeight = options.lineHeight ?? 1.8;

  if (target === 'docx') {
    const docxFile = await buildDocxFromLines(
      text.split('\n'),
      `${baseName}.docx`,
      fontSize * 2
    );
    return { file: docxFile };
  }

  const escapedParagraphs = text
    .split('\n')
    .map((line) => (line.trim() === '' ? '<p>&nbsp;</p>' : `<p>${escapeHtml(line)}</p>`))
    .join('\n');

  const extraCss = `
    body { font-size: ${fontSize}px; line-height: ${lineHeight}; }
    p { margin: 0.35em 0; white-space: pre-wrap; }
  `;
  const fullHtml = wrapPrintableHtml(escapedParagraphs, extraCss, baseName);
  const pdfFile = await htmlToPdfFile(fullHtml, `${baseName}.pdf`, {
    landscape: Boolean(options.landscape),
    margin: 'normal'
  });
  return { file: pdfFile };
}

/**
 * 将多个结果文件打包为 ZIP
 */
export async function packFilesToZip(files: File[], zipName: string): Promise<File> {
  const zip = new JSZip();
  const used = new Map<string, number>();
  for (const f of files) {
    let name = f.name;
    const count = used.get(name) || 0;
    if (count > 0) {
      const dot = name.lastIndexOf('.');
      name = dot > 0 ? `${name.slice(0, dot)}_${count}${name.slice(dot)}` : `${name}_${count}`;
    }
    used.set(f.name, count + 1);
    zip.file(name, await f.arrayBuffer());
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  return new File([blob], zipName.endsWith('.zip') ? zipName : `${zipName}.zip`, {
    type: 'application/zip'
  });
}

/**
 * 9. PPTX (.pptx) -> PDF / Markdown / TXT
 */
export async function convertPptxToTarget(
  file: File,
  target: 'pdf' | 'md' | 'txt',
  pdfOptions: PdfExportOptions = {}
): Promise<{ file: File; previewText: string; slideCount: number }> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)/i)?.[1] || '0', 10);
      return na - nb;
    });

  if (slideFiles.length === 0) {
    throw new Error('未在文件中找到幻灯片内容，请确认上传的是标准 .pptx 文件。');
  }

  const parser = new DOMParser();
  const slides: { index: number; lines: string[] }[] = [];

  for (let i = 0; i < slideFiles.length; i++) {
    const xmlStr = await zip.files[slideFiles[i]].async('string');
    const doc = parser.parseFromString(xmlStr, 'application/xml');
    const pNodes = Array.from(doc.getElementsByTagName('a:p'));
    const lines: string[] = [];
    for (const pNode of pNodes) {
      const tNodes = Array.from(pNode.getElementsByTagName('a:t'));
      const text = tNodes.map((n) => n.textContent || '').join('').trim();
      if (text) lines.push(text);
    }
    slides.push({ index: i + 1, lines });
  }

  const baseName = stripExtension(file.name);
  const mdText = slides
    .map(
      (s) =>
        `## 第 ${s.index} 页\n\n${
          s.lines.length
            ? s.lines.map((l, idx) => (idx === 0 ? `### ${l}` : `- ${l}`)).join('\n')
            : '（本页无文字内容）'
        }`
    )
    .join('\n\n---\n\n');
  const txtText = slides
    .map((s) => `=== 第 ${s.index} 页 ===\n${s.lines.join('\n') || '（本页无文字内容）'}`)
    .join('\n\n');

  if (target === 'txt') {
    return {
      slideCount: slides.length,
      previewText: txtText,
      file: new File([txtText], `${baseName}.txt`, { type: 'text/plain;charset=utf-8' })
    };
  }
  if (target === 'md') {
    return {
      slideCount: slides.length,
      previewText: mdText,
      file: new File([mdText], `${baseName}.md`, { type: 'text/markdown;charset=utf-8' })
    };
  }

  const slidesHtml = slides
    .map((s) => {
      const title = s.lines[0] ? `<h1>${escapeHtml(s.lines[0])}</h1>` : `<h1>第 ${s.index} 页</h1>`;
      const rest = s.lines
        .slice(1)
        .map((line) => `<p>${escapeHtml(line)}</p>`)
        .join('');
      return `<section class="slide-page"><div class="slide-badge">第 ${s.index} / ${slides.length} 页</div>${title}<div class="slide-body">${rest || '<p style="color:#666">（本页仅包含图形或空白）</p>'}</div></section>`;
    })
    .join('');

  const pptCss = `
    .slide-page {
      border: 1.5px solid #d5decb;
      border-radius: 12px;
      padding: 28px 34px;
      margin-bottom: 18px;
      min-height: 520px;
      background: #ffffff;
      page-break-after: always;
    }
    .slide-page:last-child { page-break-after: auto; }
    .slide-badge {
      font-size: 12px;
      color: #4d8b31;
      font-weight: 700;
      margin-bottom: 10px;
    }
    .slide-page h1 {
      font-size: 24px;
      border-bottom: 2px solid #e7f3dc;
      padding-bottom: 10px;
      margin-top: 0;
    }
    .slide-body p { font-size: 15px; line-height: 1.8; margin: 10px 0; }
  `;

  const fullHtml = wrapPrintableHtml(slidesHtml, pptCss, baseName);
  const pdfFile = await htmlToPdfFile(fullHtml, `${baseName}.pdf`, {
    landscape: true,
    margin: 'narrow',
    ...pdfOptions
  });
  return { slideCount: slides.length, previewText: mdText, file: pdfFile };
}

/**
 * 10. 字幕互转（SRT / VTT / ASS）+ 时间轴偏移 + 纯文稿提取
 */
interface SubtitleCue {
  startMs: number;
  endMs: number;
  text: string;
}

function parseTimestampMs(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length === 3) {
    const h = parseInt(parts[0], 10) || 0;
    const m = parseInt(parts[1], 10) || 0;
    const s = parseFloat(parts[2]) || 0;
    return Math.max(0, Math.round((h * 3600 + m * 60 + s) * 1000));
  }
  if (parts.length === 2) {
    const m = parseInt(parts[0], 10) || 0;
    const s = parseFloat(parts[1]) || 0;
    return Math.max(0, Math.round((m * 60 + s) * 1000));
  }
  return 0;
}

function formatTimestamp(ms: number, sep: ',' | '.'): string {
  const safe = Math.max(0, Math.round(ms));
  const h = Math.floor(safe / 3600000);
  const m = Math.floor((safe % 3600000) / 60000);
  const s = Math.floor((safe % 60000) / 1000);
  const millis = safe % 1000;
  return (
    String(h).padStart(2, '0') +
    ':' +
    String(m).padStart(2, '0') +
    ':' +
    String(s).padStart(2, '0') +
    sep +
    String(millis).padStart(3, '0')
  );
}

export function convertSubtitles(
  content: string,
  baseName: string,
  target: 'srt' | 'vtt' | 'txt',
  offsetSeconds = 0
): { file: File; previewText: string; cueCount: number } {
  const normalized = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
  const cues: SubtitleCue[] = [];
  const offsetMs = Math.round(offsetSeconds * 1000);

  if (/^Dialogue:/m.test(normalized)) {
    for (const line of normalized.split('\n')) {
      if (!line.startsWith('Dialogue:')) continue;
      const body = line.slice('Dialogue:'.length).trim();
      const parts = body.split(',');
      if (parts.length < 10) continue;
      const startMs = parseTimestampMs(parts[1]);
      const endMs = parseTimestampMs(parts[2]);
      const text = parts
        .slice(9)
        .join(',')
        .replace(/\{[^}]*\}/g, '')
        .replace(/\\N/g, '\n')
        .trim();
      if (text) {
        cues.push({
          startMs: Math.max(0, startMs + offsetMs),
          endMs: Math.max(0, endMs + offsetMs),
          text
        });
      }
    }
  } else {
    const blocks = normalized.replace(/^WEBVTT[^\n]*\n+/i, '').split(/\n{2,}/);
    for (const block of blocks) {
      const lines = block
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const timeIdx = lines.findIndex((l) => l.includes('-->'));
      if (timeIdx < 0) continue;
      const [startRaw, endRaw] = lines[timeIdx].split('-->');
      const startMs = parseTimestampMs(startRaw);
      const endMs = parseTimestampMs((endRaw || '').split(/\s+/)[0]);
      const text = lines
        .slice(timeIdx + 1)
        .join('\n')
        .replace(/<[^>]+>/g, '')
        .trim();
      if (text) {
        cues.push({
          startMs: Math.max(0, startMs + offsetMs),
          endMs: Math.max(0, endMs + offsetMs),
          text
        });
      }
    }
  }

  if (cues.length === 0) {
    throw new Error('未识别到有效字幕条目，请确认为标准 SRT / VTT / ASS / SSA 字幕内容。');
  }

  if (target === 'txt') {
    const txt = cues.map((c) => c.text.replace(/\n+/g, ' ')).join('\n');
    return {
      cueCount: cues.length,
      previewText: txt,
      file: new File([txt], `${baseName}.txt`, { type: 'text/plain;charset=utf-8' })
    };
  }

  if (target === 'vtt') {
    const vtt =
      'WEBVTT\n\n' +
      cues
        .map(
          (c) =>
            `${formatTimestamp(c.startMs, '.')} --> ${formatTimestamp(c.endMs, '.')}\n${c.text}`
        )
        .join('\n\n');
    return {
      cueCount: cues.length,
      previewText: vtt,
      file: new File([vtt], `${baseName}.vtt`, { type: 'text/vtt;charset=utf-8' })
    };
  }

  const srt = cues
    .map(
      (c, idx) =>
        `${idx + 1}\n${formatTimestamp(c.startMs, ',')} --> ${formatTimestamp(c.endMs, ',')}\n${c.text}`
    )
    .join('\n\n');
  return {
    cueCount: cues.length,
    previewText: srt,
    file: new File([srt], `${baseName}.srt`, {
      type: 'application/x-subrip;charset=utf-8'
    })
  };
}
