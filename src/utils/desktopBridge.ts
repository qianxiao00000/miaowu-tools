const DEFAULT_EXPORT_DIR_KEY = 'miaowu_default_export_dir';

export interface SaveFileResult {
  saved: boolean;
  canceled?: boolean;
  filePath?: string;
}

export interface BatchRenameItem {
  oldPath: string;
  newName: string;
}

export interface BatchRenameResult {
  oldPath: string;
  newPath?: string;
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

declare global {
  interface Window {
    miaowuFiles?: {
      saveFile: (
        filename: string,
        bytes: Uint8Array,
        defaultDir?: string | null
      ) => Promise<SaveFileResult>;
      pickFolder: () => Promise<string | null>;
      showInFolder: (filePath: string) => Promise<boolean>;
      batchRename: (items: BatchRenameItem[]) => Promise<BatchRenameResult[]>;
      getPathForFile: (file: File) => string;
    };
  }
}

export function getDefaultExportDir(): string {
  try {
    return localStorage.getItem(DEFAULT_EXPORT_DIR_KEY) || '';
  } catch {
    return '';
  }
}

export function setDefaultExportDir(dir: string): void {
  try {
    if (dir) {
      localStorage.setItem(DEFAULT_EXPORT_DIR_KEY, dir);
    } else {
      localStorage.removeItem(DEFAULT_EXPORT_DIR_KEY);
    }
    window.dispatchEvent(new Event('miaowu-export-dir-changed'));
  } catch {
    // 忽略
  }
}

export async function pickDefaultExportDir(): Promise<string | null> {
  if (!window.miaowuFiles?.pickFolder) return null;
  const folder = await window.miaowuFiles.pickFolder();
  if (folder) {
    setDefaultExportDir(folder);
  }
  return folder;
}

export async function saveOutputFile(file: File): Promise<SaveFileResult> {
  if (window.miaowuFiles?.saveFile) {
    const buffer = await file.arrayBuffer();
    const defaultDir = getDefaultExportDir();
    return await window.miaowuFiles.saveFile(
      file.name,
      new Uint8Array(buffer),
      defaultDir || undefined
    );
  }

  // 非 Electron 环境降级为浏览器下载
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { saved: true };
}

export async function showFileInFolder(filePath: string): Promise<boolean> {
  if (!window.miaowuFiles?.showInFolder || !filePath) return false;
  return await window.miaowuFiles.showInFolder(filePath);
}

export function getLocalFilePath(file: File): string {
  if (window.miaowuFiles?.getPathForFile) {
    const p = window.miaowuFiles.getPathForFile(file);
    if (p) return p;
  }
  return (file as File & { path?: string }).path || '';
}
