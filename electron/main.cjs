const { app, BrowserWindow, dialog, ipcMain, Menu, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DIST_DIR = path.join(__dirname, '..', 'dist');
const HOST = '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

let mainWindow = null;
let staticServer = null;

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const indexPath = path.join(DIST_DIR, 'index.html');
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', `http://${HOST}`);
      let pathname;
      try {
        pathname = decodeURIComponent(reqUrl.pathname);
      } catch {
        res.writeHead(400);
        res.end('Bad Request');
        return;
      }

      let filePath = path.normalize(path.join(DIST_DIR, pathname));
      if (!filePath.startsWith(DIST_DIR)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      try {
        if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
          filePath = path.join(filePath, 'index.html');
        }
        if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
          filePath = indexPath;
        }
      } catch {
        filePath = indexPath;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(500);
          res.end('Internal Server Error');
          return;
        }
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': data.length
        });
        if (req.method === 'HEAD') {
          res.end();
        } else {
          res.end(data);
        }
      });
    });

    server.once('error', reject);
    server.listen(0, HOST, () => {
      const addr = server.address();
      resolve({ server, url: `http://${HOST}:${addr.port}/` });
    });
  });
}

async function renderHtmlToPdfBuffer(html, options = {}) {
  const tempFile = path.join(
    os.tmpdir(),
    `miaowu-pdf-${Date.now()}-${Math.random().toString(36).slice(2)}.html`
  );
  fs.writeFileSync(tempFile, String(html || ''), 'utf8');

  const printWin = new BrowserWindow({
    show: false,
    width: 1024,
    height: 1400,
    webPreferences: {
      javascript: false,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  try {
    await printWin.loadFile(tempFile);
    await new Promise((r) => setTimeout(r, 250));

    const marginPreset = options.margin || 'normal';
    const marginInches =
      marginPreset === 'none'
        ? 0
        : marginPreset === 'narrow'
          ? 0.28
          : 0.55;

    const pdfBuffer = await printWin.webContents.printToPDF({
      printBackground: true,
      landscape: Boolean(options.landscape),
      pageSize: options.pageSize || 'A4',
      preferCSSPageSize: Boolean(options.preferCSSPageSize),
      margins: {
        top: marginInches,
        bottom: marginInches,
        left: marginInches,
        right: marginInches
      }
    });

    return new Uint8Array(pdfBuffer);
  } finally {
    if (!printWin.isDestroyed()) {
      printWin.destroy();
    }
    try {
      fs.unlinkSync(tempFile);
    } catch {}
  }
}

function resolveUniqueFilePath(dir, filename) {
  const ext = path.extname(filename);
  const base = path.basename(filename, ext);
  let candidate = path.join(dir, filename);
  let counter = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base} (${counter})${ext}`);
    counter += 1;
  }
  return candidate;
}

function registerIpc() {
  ipcMain.on('window:minimize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.minimize();
  });

  ipcMain.on('window:toggle-maximize', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  });

  ipcMain.on('window:close', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.close();
  });

  ipcMain.handle('window:is-maximized', () => {
    return Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isMaximized());
  });

  ipcMain.handle('window:is-always-on-top', () => {
    return Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isAlwaysOnTop());
  });

  ipcMain.handle('window:set-always-on-top', (_event, flag) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    mainWindow.setAlwaysOnTop(Boolean(flag));
    return mainWindow.isAlwaysOnTop();
  });

  ipcMain.handle('doc:html-to-pdf', async (_event, html, options) => {
    return await renderHtmlToPdfBuffer(html, options);
  });

  ipcMain.handle('file:pick-folder', async () => {
    if (!mainWindow || mainWindow.isDestroyed()) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '选择默认导出文件夹',
      properties: ['openDirectory', 'createDirectory']
    });
    if (res.canceled || !res.filePaths.length) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('file:save', async (_event, { filename, bytes, defaultDir }) => {
    const safeName = path.basename(String(filename || 'export.bin'));
    const buffer = Buffer.from(bytes);

    if (defaultDir && fs.existsSync(defaultDir) && fs.statSync(defaultDir).isDirectory()) {
      const targetPath = resolveUniqueFilePath(defaultDir, safeName);
      fs.writeFileSync(targetPath, buffer);
      return { saved: true, filePath: targetPath };
    }

    if (!mainWindow || mainWindow.isDestroyed()) {
      return { saved: false, canceled: true };
    }

    const res = await dialog.showSaveDialog(mainWindow, {
      title: '保存文件',
      defaultPath: path.join(app.getPath('downloads'), safeName)
    });
    if (res.canceled || !res.filePath) {
      return { saved: false, canceled: true };
    }
    fs.writeFileSync(res.filePath, buffer);
    return { saved: true, filePath: res.filePath };
  });

  ipcMain.handle('file:show-in-folder', (_event, filePath) => {
    if (filePath && fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
      return true;
    }
    return false;
  });

  ipcMain.handle('file:batch-rename', async (_event, items) => {
    const results = [];
    if (!Array.isArray(items)) return results;

    for (const item of items) {
      const oldPath = String(item.oldPath || '');
      const newName = path.basename(String(item.newName || ''));
      if (!oldPath || !newName || !fs.existsSync(oldPath)) {
        results.push({ oldPath, ok: false, error: '源文件不存在或新名称无效' });
        continue;
      }
      const dir = path.dirname(oldPath);
      const newPath = path.join(dir, newName);
      if (oldPath === newPath) {
        results.push({ oldPath, newPath, ok: true, skipped: true });
        continue;
      }
      if (fs.existsSync(newPath) && oldPath.toLowerCase() !== newPath.toLowerCase()) {
        results.push({ oldPath, newPath, ok: false, error: '目标文件名已存在' });
        continue;
      }
      try {
        fs.renameSync(oldPath, newPath);
        results.push({ oldPath, newPath, ok: true });
      } catch (err) {
        results.push({ oldPath, newPath, ok: false, error: err.message });
      }
    }
    return results;
  });
}

function createWindow(url) {
  Menu.setApplicationMenu(null);

  const iconPath = path.join(DIST_DIR, 'cat-icon.png');
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: '喵呜工具',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    frame: false,
    backgroundColor: '#FAF7EE',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('maximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:maximized-changed', true);
    }
  });

  mainWindow.on('unmaximize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('window:maximized-changed', false);
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    if (targetUrl.startsWith('http://') || targetUrl.startsWith('https://')) {
      shell.openExternal(targetUrl);
    }
    return { action: 'deny' };
  });

  mainWindow.loadURL(url);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    registerIpc();
    const { server, url } = await startStaticServer();
    staticServer = server;
    createWindow(url);
  });

  app.on('window-all-closed', () => {
    if (staticServer) {
      try {
        staticServer.close();
      } catch {}
    }
    app.quit();
  });
}
