const { contextBridge } = require("electron");

// Expõe informações mínimas e seguras para a aplicação web
contextBridge.exposeInMainWorld("desktop", {
  isDesktop: true,
  platform: process.platform,
});

// Sinaliza que esta build é o app desktop restrito a Login + PDV
contextBridge.exposeInMainWorld("__DESKTOP_PDV__", true);
