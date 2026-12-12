import path from 'path';
import { fileURLToPath } from 'url';
import { app, BrowserWindow, Menu, shell, dialog } from 'electron';
import { startEmbeddedServer } from '../server/createApiApp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow = null;
let embeddedServer = null;
let localUrl = '';
let localOrigin = '';

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function openExternalSafely(rawUrl) {
  if (!isSafeExternalUrl(rawUrl)) return;
  try {
    const parsed = new URL(rawUrl);
    shell.openExternal(parsed.toString()).catch(() => {});
  } catch {
    // Ignore malformed URLs
  }
}

function buildApplicationMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac
      ? [
          {
            label: '墨闻',
            submenu: [
              { label: '关于 墨闻', role: 'about' },
              { type: 'separator' },
              { label: '隐藏 墨闻', role: 'hide' },
              { label: '隐藏其他', role: 'hideOthers' },
              { label: '显示全部', role: 'unhide' },
              { type: 'separator' },
              { label: '退出 墨闻', role: 'quit' },
            ],
          },
        ]
      : []),
    {
      label: '文件',
      submenu: [
        {
          label: '重新加载新闻',
          accelerator: 'CmdOrCtrl+R',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.reload();
            }
          },
        },
        { type: 'separator' },
        isMac ? { label: '关闭窗口', role: 'close' } : { label: '退出', role: 'quit' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { label: '撤销', role: 'undo' },
        { label: '重做', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', role: 'cut' },
        { label: '复制', role: 'copy' },
        { label: '粘贴', role: 'paste' },
        { label: '全选', role: 'selectAll' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { label: '重置缩放', role: 'resetZoom' },
        { label: '放大字体', role: 'zoomIn' },
        { label: '缩小字体', role: 'zoomOut' },
        { type: 'separator' },
        { label: '切换全屏', role: 'togglefullscreen' },
      ],
    },
    {
      label: '窗口',
      submenu: [
        { label: '最小化', role: 'minimize' },
        { label: '缩放', role: 'zoom' },
        ...(isMac ? [{ type: 'separator' }, { label: '全部前置', role: 'front' }] : []),
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function createMainWindow(iconPath) {
  const win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: '墨闻 · InkPress',
    icon: iconPath,
    backgroundColor: '#FAF9F6',
    show: false,
    autoHideMenuBar: process.platform !== 'darwin',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  // Never open secondary Electron windows; route valid external HTTP(S) links to the system browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafely(url);
    return { action: 'deny' };
  });

  // Keep in-app navigation strictly confined to the local loopback server origin.
  win.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.origin === localOrigin) {
        return;
      }
      event.preventDefault();
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        openExternalSafely(parsed.toString());
      }
    } catch {
      event.preventDefault();
    }
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  win.loadURL(localUrl).catch((err) => {
    dialog.showErrorBox(
      '墨闻启动失败',
      `无法加载内置新闻服务页面：${err instanceof Error ? err.message : String(err)}`
    );
  });

  mainWindow = win;
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      const distDir = app.isPackaged
        ? path.join(app.getAppPath(), 'dist')
        : path.resolve(__dirname, '..', 'dist');
      const windowIconPath = path.join(distDir, 'icon.png');

      const started = await startEmbeddedServer(distDir, 0);
      embeddedServer = started.server;
      localUrl = started.url;
      localOrigin = new URL(localUrl).origin;

      buildApplicationMenu();
      createMainWindow(windowIconPath);

      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0 && localUrl) {
          createMainWindow(windowIconPath);
        }
      });
    } catch (err) {
      dialog.showErrorBox(
        '墨闻服务初始化失败',
        err instanceof Error ? err.message : '内置 RSS 抓取服务启动异常，请重试。'
      );
      app.quit();
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('before-quit', () => {
    if (embeddedServer) {
      embeddedServer.close();
      embeddedServer = null;
    }
  });
}
