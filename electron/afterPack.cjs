const fs = require('node:fs');
const path = require('node:path');

/**
 * 打包后深度瘦身钩子：
 * 1. 只保留简体中文与英文 pak 语言包（立减 ~47 MB）
 * 2. 清理 5.4 MB 的 LICENSES.chromium.html
 */
exports.default = async function afterPack(context) {
  const appOutDir = context.appOutDir;
  const localesDir = path.join(appOutDir, 'locales');
  const keepLocales = new Set(['zh-CN.pak', 'en-US.pak']);

  if (fs.existsSync(localesDir)) {
    for (const file of fs.readdirSync(localesDir)) {
      if (!keepLocales.has(file)) {
        try {
          fs.unlinkSync(path.join(localesDir, file));
        } catch {}
      }
    }
  }

  for (const extra of ['LICENSES.chromium.html', 'LICENSE.electron.txt']) {
    const p = path.join(appOutDir, extra);
    if (fs.existsSync(p)) {
      try {
        fs.unlinkSync(p);
      } catch {}
    }
  }
};
