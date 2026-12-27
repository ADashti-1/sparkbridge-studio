const { app, BrowserWindow, shell } = require('electron');
const path = require('path');
const fs = require('fs');

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 420,
    minHeight: 600,
    backgroundColor: '#09090b',
    title: 'SparkBridge Studio',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Allow Web Serial / Bluetooth device selection on desktop
  win.webContents.session.on('select-serial-port', (event, portList, _webContents, callback) => {
    event.preventDefault();
    if (portList && portList.length > 0) {
      callback(portList[0].portId);
    } else {
      callback('');
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  const devUrl = process.env.SPARKBRIDGE_DEV_URL;
  const bundledIndex = path.join(process.resourcesPath, 'studio', 'index.html');
  const localDistIndex = path.join(__dirname, '..', 'studio', 'dist', 'index.html');

  if (devUrl) {
    win.loadURL(devUrl);
  } else if (fs.existsSync(bundledIndex)) {
    win.loadFile(bundledIndex);
  } else if (fs.existsSync(localDistIndex)) {
    win.loadFile(localDistIndex);
  } else {
    win.loadURL('http://localhost:5173');
  }
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
