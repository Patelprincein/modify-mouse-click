const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, dialog, globalShortcut } = require('electron');
const path = require('path');
const { MouseHookEngine } = require('./engine/mouseHook');
const { ProfileManager } = require('./engine/profileManager');
const { BluetoothDeviceManager } = require('./bluetooth/deviceManager');

let mainWindow = null;
let tray = null;
let mouseHook = null;
let profileManager = null;
let bluetoothManager = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 900,
    minHeight: 650,
    frame: false,
    transparent: false,
    backgroundColor: '#0a0a1a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    icon: path.join(__dirname, '..', '..', 'assets', 'icon.png'),
    show: false,
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('close', (e) => {
    if (!app.isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

function createTray() {
  const iconPath = path.join(__dirname, '..', '..', 'assets', 'icon.png');
  let trayIcon;
  try {
    trayIcon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  } catch {
    trayIcon = nativeImage.createEmpty();
  }

  tray = new Tray(trayIcon);
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show App',
      click: () => {
        mainWindow.show();
        mainWindow.focus();
      },
    },
    {
      label: 'Toggle Hook',
      click: () => {
        if (mouseHook && mouseHook.isActive) {
          mouseHook.stop();
        } else if (mouseHook) {
          mouseHook.start();
        }
        updateTrayTooltip();
      },
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        app.isQuitting = true;
        if (mouseHook) mouseHook.stop();
        app.quit();
      },
    },
  ]);

  tray.setToolTip('Mouse Click Modifier');
  tray.setContextMenu(contextMenu);
  tray.on('double-click', () => {
    mainWindow.show();
    mainWindow.focus();
  });
}

function updateTrayTooltip() {
  if (tray) {
    const status = mouseHook && mouseHook.isActive ? 'Active' : 'Paused';
    tray.setToolTip(`Mouse Click Modifier – ${status}`);
  }
}

function setupIPC() {
  // ── Window Controls ──
  ipcMain.handle('window:minimize', () => mainWindow.minimize());
  ipcMain.handle('window:maximize', () => {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.handle('window:close', () => mainWindow.hide());

  // ── Mouse Hook ──
  ipcMain.handle('hook:start', () => {
    if (mouseHook) {
      mouseHook.start();
      updateTrayTooltip();
      return { success: true };
    }
    return { success: false, error: 'Hook engine not initialized' };
  });

  ipcMain.handle('hook:stop', () => {
    if (mouseHook) {
      mouseHook.stop();
      updateTrayTooltip();
      return { success: true };
    }
    return { success: false, error: 'Hook engine not initialized' };
  });

  ipcMain.handle('hook:status', () => {
    return { active: mouseHook ? mouseHook.isActive : false };
  });

  ipcMain.handle('hook:setMappings', (_event, mappings) => {
    if (mouseHook) {
      mouseHook.setMappings(mappings);
      return { success: true };
    }
    return { success: false };
  });

  // ── Profile Manager ──
  ipcMain.handle('profile:list', () => profileManager.listProfiles());
  ipcMain.handle('profile:load', (_event, name) => profileManager.loadProfile(name));
  ipcMain.handle('profile:save', (_event, name, mappings) => profileManager.saveProfile(name, mappings));
  ipcMain.handle('profile:delete', (_event, name) => profileManager.deleteProfile(name));
  ipcMain.handle('profile:getActive', () => profileManager.getActiveProfile());
  ipcMain.handle('profile:setActive', (_event, name) => {
    profileManager.setActiveProfile(name);
    const profile = profileManager.loadProfile(name);
    if (profile && mouseHook) {
      mouseHook.setMappings(profile.mappings);
    }
    return { success: true };
  });

  // ── Bluetooth ──
  ipcMain.handle('bluetooth:list', async () => {
    return await bluetoothManager.listDevices();
  });

  ipcMain.handle('bluetooth:refresh', async () => {
    return await bluetoothManager.listDevices();
  });

  ipcMain.handle('bluetooth:openSettings', () => {
    bluetoothManager.openBluetoothSettings();
    return { success: true };
  });
}

app.whenReady().then(() => {
  // Initialize managers
  profileManager = new ProfileManager();
  bluetoothManager = new BluetoothDeviceManager();
  mouseHook = new MouseHookEngine();

  // Load active profile mappings
  const activeProfile = profileManager.getActiveProfile();
  if (activeProfile) {
    const profile = profileManager.loadProfile(activeProfile);
    if (profile) {
      mouseHook.setMappings(profile.mappings);
    }
  }

  createWindow();
  createTray();
  setupIPC();

  globalShortcut.register('CommandOrControl+Shift+M', () => {
    if (mouseHook) {
      if (mouseHook.isActive) {
        mouseHook.stop();
      } else {
        mouseHook.start();
      }
      updateTrayTooltip();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('hook:status-changed', mouseHook.isActive);
      }
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  // Don't quit — stay in tray
});

app.on('before-quit', () => {
  app.isQuitting = true;
  if (mouseHook) mouseHook.stop();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
