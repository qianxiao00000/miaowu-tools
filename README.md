<div align="center">
  <img src="public/cat-icon.png" width="88" alt="喵呜工具" />
  <h1>喵呜工具（Miaowu Tools）</h1>
  <p><strong>纯本地离线 · 零广告免登录 · 开箱即用的桌面办公与效率工具箱</strong></p>
  <p>
    <img src="https://img.shields.io/badge/Platform-Windows%20x64-4A7C59?style=flat-square" alt="Platform" />
    <img src="https://img.shields.io/badge/Offline-100%25%20%E6%9C%AC%E5%9C%B0%E5%A4%84%E7%90%86-4A7C59?style=flat-square" alt="Offline" />
    <img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT License" />
  </p>
</div>

---

## 简介

**喵呜工具**是一款面向中文日常办公与个人效率场景深度定制的本地桌面工具箱。所有文件转换、图片证件处理、PDF 排版加密与文本清洗均**在本地设备离线完成**，无需注册登录、无水印套路、不上传任何隐私文件。

- **一拖即用**：工作台首页支持直接拖入文件或按 `Ctrl + V` 粘贴截图/文本，自动识别格式并跳转至对应工具。
- **全局秒搜**：任意界面按 `Ctrl + K` 即可呼出全局工具检索。
- **常驻专注台**：内置番茄钟与纯离线合成白噪音（雨声、壁炉、森林、海浪、咖啡馆等），切换工具不断播。
- **窗口置顶与浅/深色自适应**：支持一键置顶窗口对照处理资料，提供护眼暖白与深林暗色两套主题。

---

## 界面预览

| 工作台首页 | 文档转换（左右分栏） |
| :---: | :---: |
| ![工作台首页](docs-images/workbench.png) | ![文档转换](docs-images/converter.png) |

| 日期间隔与推算 | 专注番茄钟与白噪音 |
| :---: | :---: |
| ![日期间隔计算](docs-images/date-calc.png) | ![专注与白噪音](docs-images/focus.png) |

---

## 核心功能一览（7 大分类 · 70+ 精选实用工具）

### 1. 文档转换
- **Word / PPT / Excel 离线转换**：Word 转矢量 PDF、Word 导出 Markdown/纯文本、PPT 提取文本与讲义 PDF、Excel 多工作表转 PDF / CSV / JSON / HTML、JSON/CSV 转 Excel 表格。
- **文本与字幕互转**：Markdown / HTML / TXT 排版导出 PDF 或 Word，SRT / VTT / ASS 字幕互转与纯文本提纯。
- **PDF 转文档**：离线提取 PDF 文本并导出为 Word (`.docx`)、Markdown 或 TXT。

### 2. PDF 专享
- **多图 / 发票合并 A4 PDF**：多张发票、扫描图自动排版拼合为标准 A4 PDF。
- **页面整理与安全**：可视化删页与拖拽重排、全页铺满中文防盗水印、PDF 密码加密保护、页面旋转、体积压缩与逐页导出高清 PNG。

### 3. 图片与证件
- **办公高频刚需**：**手机拍照转白底扫描件**（去阴影提亮）、**证件照处理**（一寸/二寸裁切、红蓝白换底色、精确限制 KB 体积）、**隐私打码**（涂抹马赛克/模糊遮挡）。
- **日常图片处理**：长图纵横拼接、万能图片格式批量互转（含 HEIC / WebP / PNG / JPG）、批量压缩、尺寸缩放、矩形/圆形裁剪、本地中英文 OCR 识字、二维码生成与批量水印。

### 4. 音视频与动图
- 视频截取、压缩、分辨率调整、画面裁剪、视频转高清 GIF、多图合成 GIF；视频提取音频（MP3/AAC/WAV）、音频截取、合并与倍速调整。

### 5. 文本整理
- **排版清洗**：专治从 PDF 或网页复制出的异常断行，一键合并换行、自动补齐中英文间距并规范标点。
- **文本处理**：文本差异对比高亮、批量查找替换（支持正则）、删除重复行、字数/词频统计、随机密码生成、Base64 / URL 双向编解码、邮箱提取与 Markdown/CSV/HTML/JSON 表格文本互转。

### 6. 数据表格
- JSON 格式化美化、压缩、语法校验、左右差异比对、字段排序、JSON ↔ XML / CSV 互转、XML 格式化与校验。

### 7. 效率换算与专注
- **本地批量重命名**：拖入本地文件，自由组合前缀、后缀、查找替换、自动序号与日期规则，预览无误后一键原位改名。
- **日期与开发辅助**：日期间隔与工作日计算、日期加减推算、Unix 时间戳互转、Cron 定时表达式中文解析、字节存储单位换算、数字求和与随机数生成。

---

## 适用边界说明

- **Office 文档转换说明**：内置的 Word / PPT / PDF 转换采用纯前端离线解析与排版引擎，无需本机安装 Office 即可快速转换常规文档；若遇到包含复杂宏、特殊政企公文套红、复杂嵌套公式的文档，排版还原度可能与 Microsoft Office 原生导出存在细微差异，重要正式公文建议核对版式后使用。
- **图标素材提示**：若你将本项目用于二次商业分发，请自行替换 `public/` 目录下的应用图标素材。

---

## 下载与本地开发

### 直接使用（Windows x64）
前往右侧 **[Releases](../../releases)** 页面下载最新版本的 `MiaowuTools-Windows-x64.zip`，解压后双击 `喵呜工具.exe` 即可直接运行，无需安装。

### 源码构建

环境要求：Node.js 20+

```bash
# 1. 安装依赖
npm install

# 2. 启动前端开发预览
npm run dev

# 3. 编译并打包 Windows 绿色免安装目录版（输出至 release/win-unpacked）
npm run pack:dir
```

> 国内网络环境下打包 Electron 时，可先设置镜像加速环境变量：
> ```powershell
> $env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
> $env:ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"
> npm run pack:dir
> ```

---

## 开源协议与致谢

本项目基于 [MIT License](LICENSE) 开源。

感谢上游开源项目 [iib0011/omni-tools](https://github.com/iib0011/omni-tools) 提供的工具架构基础；本项目在此基础上完成了 Electron 桌面端封装、三栏工作台 UI 重构、全量简体中文本地化，并新增了文档互转、证件照与扫描件处理、批量文件重命名及离线白噪音番茄钟等桌面端功能。
