const { app, BrowserWindow, shell, protocol, net } = require("electron");
const path = require("path");
const fs = require("fs");
const url = require("url");

// Diretório da build restrita (Login + PDV)
const PDV_DIR = path.join(__dirname, "..", "dist-desktop");
const LEGACY_DIR = path.join(__dirname, "..", "dist");
const ROOT_DIR = fs.existsSync(path.join(PDV_DIR, "desktop.html")) ? PDV_DIR : LEGACY_DIR;
const ENTRY = fs.existsSync(path.join(PDV_DIR, "desktop.html")) ? "desktop.html" : "index.html";

// ES Modules não carregam via file:// (bloqueio de CORS) => usamos um scheme próprio
protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    backgroundColor: "#050505",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });

  win.loadURL(`app://local/${ENTRY}`);

  win.webContents.setWindowOpenHandler(({ url: target }) => {
    shell.openExternal(target);
    return { action: "deny" };
  });
}

app.whenReady().then(() => {
  protocol.handle("app", (request) => {
    const { pathname } = new URL(request.url);
    let filePath = path.join(ROOT_DIR, decodeURIComponent(pathname));
    if (!filePath.startsWith(ROOT_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(ROOT_DIR, ENTRY);
    }
    return net.fetch(url.pathToFileURL(filePath).toString());
  });

  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
