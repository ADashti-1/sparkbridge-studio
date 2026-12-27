const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('sparkbridgeDesktop', {
  isDesktop: true,
  platform: process.platform,
  arch: process.arch,
});
