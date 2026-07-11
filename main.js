console.log('Starting Electron main process...');
console.log('process.type:', process.type);
console.log('process.versions:', process.versions);
console.log('process.versions.electron:', process.versions.electron);

// 检查是否在Electron环境中
if (!process.versions.electron) {
  console.error('Not running in Electron environment!');
  process.exit(1);
}

// 声明Electron模块变量
let app, BrowserWindow, screen, ipcMain, Menu, MenuItem;

try {
  const electron = require('electron');
  console.log('electron module type:', typeof electron);
  console.log('electron module keys:', Object.keys(electron || {}));

  // 尝试不同的导入方式
  app = electron.app;
  BrowserWindow = electron.BrowserWindow;
  screen = electron.screen;
  ipcMain = electron.ipcMain;
  Menu = electron.Menu;
  MenuItem = electron.MenuItem;

  console.log('app:', app);
  console.log('BrowserWindow:', BrowserWindow);
  console.log('screen:', screen);
  console.log('ipcMain:', ipcMain);
  console.log('Menu:', Menu);
  console.log('MenuItem:', MenuItem);

  if (!app) {
    console.error('app is undefined! Electron module might not be loaded correctly.');
    process.exit(1);
  }

  console.log('Electron modules loaded successfully');
} catch (error) {
  console.error('Failed to load Electron modules:', error);
  process.exit(1);
}

// 保持窗口对象的全局引用，避免被垃圾回收
let mainWindow;

function createWindow() {
  // 获取屏幕尺寸
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;

  // 创建浏览器窗口（全屏尺寸）
  mainWindow = new BrowserWindow({
    width: width,        // 窗口宽度 = 屏幕工作区宽度
    height: height,      // 窗口高度 = 屏幕工作区高度
    x: 0,                // 左上角对齐
    y: 0,
    transparent: true,   // 窗口透明
    frame: false,        // 无边框
    alwaysOnTop: true,   // 始终置顶
    resizable: false,    // 不可调整大小
    skipTaskbar: true,   // 不在任务栏显示
    webPreferences: {
      nodeIntegration: true,     // 允许 Node.js 集成
      contextIsolation: false,   // 禁用上下文隔离（简化示例）
      enableRemoteModule: true   // 启用 remote 模块（如果需要）
    }
  });

  // 加载应用的 index.html
  mainWindow.loadFile('index.html');

  // IPC 通信：设置鼠标穿透
  ipcMain.on('set-ignore-mouse-events', (_event, ignore) => {
    mainWindow.setIgnoreMouseEvents(ignore, { forward: true });
  });

  // IPC 通信：显示右键菜单
  ipcMain.on('show-context-menu', (event, isAnimating, currentSpeedMultiplier) => {
    if (!mainWindow) return;

    // 保存事件发送者，供菜单回调使用
    const sender = event.sender;
    console.log(`=== RECEIVED SHOW-CONTEXT-MENU ===`);
    console.log(`Received show-context-menu: isAnimating=${isAnimating}, currentSpeedMultiplier=${currentSpeedMultiplier} (type: ${typeof currentSpeedMultiplier})`);
    console.log(`Will use this value to set menu checkbox states`);

    const menu = new Menu();

    // 暂停/恢复项（根据传入的isAnimating状态）
    const isPaused = !isAnimating;
    const toggleLabel = isPaused ? '恢复动画' : '暂停动画';
    menu.append(new MenuItem({
      label: toggleLabel,
      click: () => {
        console.log(`toggle-animation clicked: shouldPause=${!isPaused}`);
        sender.send('toggle-animation', !isPaused);
      }
    }));

    // 分隔符
    menu.append(new MenuItem({ type: 'separator' }));

    // 速度调节子菜单
    const speedMenu = new Menu();
    const speedOptions = [
      { label: '慢速 (0.5x)', multiplier: 0.5 },
      { label: '正常 (1x)', multiplier: 1.0 },
      { label: '快速 (1.5x)', multiplier: 1.5 },
      { label: '极快 (2x)', multiplier: 2.0 }
    ];

    speedOptions.forEach(option => {
      speedMenu.append(new MenuItem({
        label: option.label,
        type: 'checkbox',
        checked: Math.abs(currentSpeedMultiplier - option.multiplier) < 0.01,
        click: () => {
          console.log(`Speed option clicked: ${option.label}, multiplier=${option.multiplier}`);
          sender.send('set-speed-multiplier', option.multiplier);
        }
      }));
    });

    menu.append(new MenuItem({
      label: '速度调节',
      submenu: speedMenu
    }));

    // 分隔符
    menu.append(new MenuItem({ type: 'separator' }));

    // 退出项
    menu.append(new MenuItem({
      label: '退出',
      click: () => {
        app.quit();
      }
    }));

    // 显示菜单
    menu.popup({ window: mainWindow });
  });

  // IPC 通信：设置速度倍数
  ipcMain.on('set-speed-multiplier', (event, multiplier) => {
    console.log(`=== SET-SPEED-MULTIPLIER RECEIVED ===`);
    console.log(`Received set-speed-multiplier: multiplier=${multiplier} (type: ${typeof multiplier})`);
    // 转发到渲染进程
    event.sender.send('speed-multiplier-changed', multiplier);
    console.log(`Forwarded speed-multiplier-changed to renderer with value: ${multiplier}`);
  });

  // 打开开发者工具（调试用）
//mainWindow.webContents.openDevTools();

  // 窗口关闭事件
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}
  
// Electron 初始化完成
app.on('ready', () => {
  createWindow();

  // macOS 上点击 dock 图标时重新创建窗口
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// 所有窗口关闭时退出应用（macOS 除外）
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});