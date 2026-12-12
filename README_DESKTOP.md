# 墨闻 (InkPress) 桌面端运行与打包指南

「墨闻」已配置为 **100% 独立运行的纯公开 RSS 桌面软件**，无需配置任何 API Key，也不依赖外部服务器。双击打开后，软件会自动在本地回环地址（`127.0.0.1`）启动内置 RSS 抓取服务并打开独立桌面窗口，关闭软件时服务自动退出。

## 环境要求
- Node.js 20 或更高版本（自带 `npm`）

## 1. 安装依赖

导出项目到本地文件夹后，在终端进入项目根目录执行：

```bash
npm install
```

> 中国大陆用户如需加速 Electron 二进制下载，可先设置镜像再安装：
>
> - **macOS / Linux**：`ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm install`
> - **Windows (PowerShell)**：`$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"; npm install`

## 2. 本地直接以桌面软件运行

```bash
npm run desktop:dev
```

## 3. 打包成独立安装包 / 可执行程序

根据你的电脑系统执行对应命令，成品将生成在项目根目录下的 `release/` 文件夹中：

- **Windows（生成 `.exe` 安装包与绿色免安装便携版）**：
  ```bash
  npm run dist:win
  ```
- **macOS（生成 `.dmg` 安装镜像与 `.zip` 压缩包）**：
  ```bash
  npm run dist:mac
  ```
- **Linux（生成 `.AppImage` 可执行文件）**：
  ```bash
  npm run dist:linux
  ```
