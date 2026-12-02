import React, { useState } from 'react';
import {
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  Slider,
  Stack,
  Typography
} from '@mui/material';
import DocumentConverterCard from '@components/DocumentConverterCard';
import { packFilesToZip, stripExtension } from '@utils/documentEngine';

type TargetFormat = 'jpg' | 'png' | 'webp' | 'bmp' | 'ico';

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`无法解析图片「${file.name}」，请确认文件未损坏。`));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error(`导出 ${mime} 失败`));
      },
      mime,
      quality
    );
  });
}

/**
 * 将 Canvas 编码为标准 24-bit Windows BMP（透明像素与白底合成）
 */
function encodeCanvasToBmp24(canvas: HTMLCanvasElement): Uint8Array {
  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const rgba = ctx.getImageData(0, 0, width, height).data;

  // 24-bit BMP 每行必须 4 字节对齐
  const rowBytes = width * 3;
  const paddedRowBytes = (rowBytes + 3) & ~3;
  const pixelDataSize = paddedRowBytes * height;
  const fileSize = 14 + 40 + pixelDataSize;

  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  // BITMAPFILEHEADER (14 bytes)
  view.setUint8(0, 0x42); // 'B'
  view.setUint8(1, 0x4d); // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint16(6, 0, true);
  view.setUint16(8, 0, true);
  view.setUint32(10, 54, true); // 像素数据偏移

  // BITMAPINFOHEADER (40 bytes)
  view.setUint32(14, 40, true); // header size
  view.setInt32(18, width, true);
  view.setInt32(22, height, true); // 正数表示自底向上存储
  view.setUint16(26, 1, true); // planes
  view.setUint16(28, 24, true); // 24-bit BGR
  view.setUint32(30, 0, true); // BI_RGB 无压缩
  view.setUint32(34, pixelDataSize, true);
  view.setInt32(38, 2835, true); // 72 DPI
  view.setInt32(42, 2835, true);
  view.setUint32(46, 0, true);
  view.setUint32(50, 0, true);

  // 写入自底向上的 BGR 数据（并将透明背景与纯白合成）
  for (let y = 0; y < height; y++) {
    const srcRow = height - 1 - y;
    const dstRowOffset = 54 + y * paddedRowBytes;
    for (let x = 0; x < width; x++) {
      const sIdx = (srcRow * width + x) * 4;
      const a = rgba[sIdx + 3] / 255;
      const r = Math.round(rgba[sIdx] * a + 255 * (1 - a));
      const g = Math.round(rgba[sIdx + 1] * a + 255 * (1 - a));
      const b = Math.round(rgba[sIdx + 2] * a + 255 * (1 - a));

      const dIdx = dstRowOffset + x * 3;
      out[dIdx] = b;
      out[dIdx + 1] = g;
      out[dIdx + 2] = r;
    }
  }

  return out;
}

/**
 * 将图片封装为标准 Windows ICO（PNG-in-ICO 规范头，默认 256×256）
 */
async function encodeImageToIco(
  img: HTMLImageElement,
  size: number
): Promise<Uint8Array> {
  const icoSize = Math.max(16, Math.min(256, size));
  const canvas = document.createElement('canvas');
  canvas.width = icoSize;
  canvas.height = icoSize;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const scale = Math.min(icoSize / natW, icoSize / natH);
  const drawW = Math.round(natW * scale);
  const drawH = Math.round(natH * scale);
  const offsetX = Math.round((icoSize - drawW) / 2);
  const offsetY = Math.round((icoSize - drawH) / 2);
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

  const pngBlob = await canvasToBlob(canvas, 'image/png');
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

  // ICONDIR (6 bytes) + ICONDIRENTRY (16 bytes) + PNG payload
  const headerSize = 22;
  const buffer = new ArrayBuffer(headerSize + pngBytes.length);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  // ICONDIR
  view.setUint16(0, 0, true); // Reserved
  view.setUint16(2, 1, true); // Type: 1 = ICO
  view.setUint16(4, 1, true); // Count: 1 image

  // ICONDIRENTRY（规范：256 写 0）
  view.setUint8(6, icoSize >= 256 ? 0 : icoSize);
  view.setUint8(7, icoSize >= 256 ? 0 : icoSize);
  view.setUint8(8, 0); // Color palette
  view.setUint8(9, 0); // Reserved
  view.setUint16(10, 1, true); // Color planes
  view.setUint16(12, 32, true); // Bits per pixel
  view.setUint32(14, pngBytes.length, true); // BytesInRes
  view.setUint32(18, headerSize, true); // ImageOffset

  out.set(pngBytes, headerSize);
  return out;
}

async function convertSingleImage(
  file: File,
  target: TargetFormat,
  qualityPct: number,
  icoSize: number
): Promise<File> {
  const img = await loadImageElement(file);
  const baseName = stripExtension(file.name);

  if (target === 'ico') {
    const icoBytes = await encodeImageToIco(img, icoSize);
    const copy = new Uint8Array(icoBytes);
    return new File([copy.buffer], `${baseName}.ico`, {
      type: 'image/x-icon'
    });
  }

  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // JPG 与 24-bit BMP 不支持透明通道，先铺纯白底
  if (target === 'jpg' || target === 'bmp') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);

  if (target === 'bmp') {
    const bmpBytes = encodeCanvasToBmp24(canvas);
    const copy = new Uint8Array(bmpBytes);
    return new File([copy.buffer], `${baseName}.bmp`, {
      type: 'image/bmp'
    });
  }

  if (target === 'png') {
    const blob = await canvasToBlob(canvas, 'image/png');
    return new File([blob], `${baseName}.png`, { type: 'image/png' });
  }

  const quality = Math.max(0.1, Math.min(1, qualityPct / 100));
  if (target === 'webp') {
    const blob = await canvasToBlob(canvas, 'image/webp', quality);
    return new File([blob], `${baseName}.webp`, { type: 'image/webp' });
  }

  const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
  return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
}

function formatKB(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ImageConverter() {
  const [files, setFiles] = useState<File[]>([]);
  const [target, setTarget] = useState<TargetFormat>('jpg');
  const [quality, setQuality] = useState<number>(90);
  const [icoSize, setIcoSize] = useState<number>(256);

  const [loading, setLoading] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [summaryText, setSummaryText] = useState<string>('');

  const handleConvert = async () => {
    if (files.length === 0) return;
    setLoading(true);
    setError(null);
    setInfoNote(null);
    setResultFile(null);
    setSummaryText('');

    try {
      if (files.length === 1) {
        const src = files[0];
        setProgressText(`正在转换为 ${target.toUpperCase()}：${src.name}`);
        const out = await convertSingleImage(src, target, quality, icoSize);
        setResultFile(out);
        setInfoNote(
          `转换完成：${src.name} (${formatKB(src.size)}) → ${
            out.name
          } (${formatKB(out.size)})`
        );
      } else {
        const outputs: File[] = [];
        const lines: string[] = [];
        for (let i = 0; i < files.length; i++) {
          const src = files[i];
          setProgressText(
            `正在批量转换 (${i + 1}/${files.length})：${src.name}`
          );
          const out = await convertSingleImage(src, target, quality, icoSize);
          outputs.push(out);
          lines.push(
            `${i + 1}. ${src.name} (${formatKB(src.size)}) → ${
              out.name
            } (${formatKB(out.size)})`
          );
        }
        setProgressText('正在打包 ZIP 压缩包...');
        const zipFile = await packFilesToZip(
          outputs,
          `图片批量转${target.toUpperCase()}_${outputs.length}张.zip`
        );
        setResultFile(zipFile);
        setSummaryText(lines.join('\n'));
        setInfoNote(
          `已成功将 ${
            outputs.length
          } 张图片批量转换为 ${target.toUpperCase()} 并自动打包为 ZIP。`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '图片格式转换失败，请检查文件格式。'
      );
    } finally {
      setLoading(false);
      setProgressText(null);
    }
  };

  return (
    <DocumentConverterCard
      accept="image/*,.bmp,.ico,.webp,.jpg,.jpeg,.png,.gif,.avif,.svg"
      multiple
      fileHint="支持 JPG / PNG / WebP / BMP / GIF / SVG / ICO 单张或多张批量互转"
      files={files}
      onFilesChange={(list) => {
        setFiles(list);
        setError(null);
        setResultFile(null);
        setSummaryText('');
      }}
      actionLabel={
        files.length > 1
          ? `批量转换 ${
              files.length
            } 张图片为 ${target.toUpperCase()}（打包 ZIP）`
          : `开始转换为 ${target.toUpperCase()}`
      }
      loading={loading}
      progressText={progressText}
      disabled={files.length === 0}
      onConvert={handleConvert}
      error={error}
      infoNote={infoNote}
      resultFile={resultFile}
      resultPreviewText={summaryText || undefined}
      optionsSlot={
        <Grid container spacing={2.5} alignItems="center">
          <Grid item xs={12} sm={6} md={4}>
            <FormControl fullWidth size="small">
              <InputLabel>目标图片格式</InputLabel>
              <Select
                value={target}
                label="目标图片格式"
                onChange={(e) => setTarget(e.target.value as TargetFormat)}
              >
                <MenuItem value="jpg">
                  JPG / JPEG（兼容性最佳，自动白底）
                </MenuItem>
                <MenuItem value="png">PNG（无损画质，保留透明通道）</MenuItem>
                <MenuItem value="webp">WebP（高压缩率，适合网页发布）</MenuItem>
                <MenuItem value="bmp">BMP（标准 24-bit 无压缩位图）</MenuItem>
                <MenuItem value="ico">ICO（Windows 桌面/网站图标）</MenuItem>
              </Select>
            </FormControl>
          </Grid>

          {(target === 'jpg' || target === 'webp') && (
            <Grid item xs={12} sm={6} md={5}>
              <Stack direction="row" justifyContent="space-between">
                <Typography fontSize={13} fontWeight={600}>
                  导出画质（越高越清晰，体积越大）
                </Typography>
                <Typography fontSize={13} color="primary" fontWeight={700}>
                  {quality}%
                </Typography>
              </Stack>
              <Slider
                size="small"
                value={quality}
                min={10}
                max={100}
                onChange={(_, v) => setQuality(v as number)}
              />
            </Grid>
          )}

          {target === 'ico' && (
            <Grid item xs={12} sm={6} md={4}>
              <FormControl fullWidth size="small">
                <InputLabel>ICO 图标尺寸</InputLabel>
                <Select
                  value={icoSize}
                  label="ICO 图标尺寸"
                  onChange={(e) => setIcoSize(Number(e.target.value))}
                >
                  <MenuItem value={256}>256 × 256 px（高清标准推荐）</MenuItem>
                  <MenuItem value={128}>128 × 128 px</MenuItem>
                  <MenuItem value={64}>64 × 64 px</MenuItem>
                  <MenuItem value={48}>48 × 48 px</MenuItem>
                  <MenuItem value={32}>32 × 32 px（经典 Favicon）</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          )}
        </Grid>
      }
    />
  );
}
