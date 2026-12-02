import { tool as videoMergeVideo } from './merge-video/meta';
import { tool as changeSpeed } from './change-speed/meta';
import { gifTools } from './gif';
import { tool as trimVideo } from './trim/meta';
import { tool as compressVideo } from './compress/meta';
import { tool as cropVideo } from './crop-video/meta';
import { tool as addAudio } from './add-audio/meta';
import { tool as resizeVideo } from './resize/meta';

// 已精简移除低频项：flip, loop, rotate
export const videoTools = [
  compressVideo,
  trimVideo,
  cropVideo,
  videoMergeVideo,
  changeSpeed,
  addAudio,
  resizeVideo,
  ...gifTools
];
