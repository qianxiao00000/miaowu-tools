import { tool as docScanner } from './doc-scanner/meta';
import { tool as privacyMosaic } from './privacy-mosaic/meta';
import { tool as idPhotoHelper } from './id-photo-helper/meta';
import { tool as imageStitch } from './image-stitch/meta';
import { tool as imageConverter } from './image-converter/meta';
import { tool as compressImage } from './compress/meta';
import { tool as resizeImage } from './resize/meta';
import { tool as cropImage } from './crop/meta';
import { tool as imageToText } from './image-to-text/meta';
import { tool as qrCodeGenerator } from './qr-code/meta';
import { tool as watermark } from './watermark/meta';
import { tool as rotateImage } from './rotate/meta';
import { tool as splitImage } from './split/meta';

// 已精简移除 23MB 在线模型依赖的 remove-background、老旧英文 editor 及冷门透明度/改色/纯透明图
export const imageGenericTools = [
  docScanner,
  privacyMosaic,
  idPhotoHelper,
  imageStitch,
  imageConverter,
  compressImage,
  resizeImage,
  cropImage,
  imageToText,
  qrCodeGenerator,
  watermark,
  rotateImage,
  splitImage
];
