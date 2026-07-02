const { app, BrowserWindow, ipcMain, Tray, Menu, globalShortcut } = require("electron");
const path = require("path");
const fs = require("fs");
const lookup = require("./lookup");

let win = null;
let tray = null;

// Persist the last window position/size so the note reappears where you left it.
const stateFile = () => path.join(app.getPath("userData"), "window-state.json");

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(stateFile(), "utf8"));
  } catch {
    return { width: 280, height: 300 };
  }
}

function saveState() {
  if (!win) return;
  const b = win.getBounds();
  try {
    fs.writeFileSync(stateFile(), JSON.stringify(b));
  } catch {}
}

function createWindow() {
  const s = loadState();
  win = new BrowserWindow({
    width: s.width || 280,
    height: s.height || 300,
    x: s.x,
    y: s.y,
    minWidth: 220,
    minHeight: 150,
    frame: false,          // custom title bar (see .bar in the renderer)
    alwaysOnTop: true,     // it's a sticky note — keep it above other windows
    resizable: true,
    skipTaskbar: false,
    transparent: true,     // lets the rounded corners + peel show through
    backgroundColor: "#00000000",
    icon: path.join(__dirname, "src", "icon.ico"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadFile(path.join(__dirname, "src", "index.html"));
  win.on("moved", saveState);
  win.on("resize", saveState);
  win.on("close", saveState);
  win.on("closed", () => (win = null));
}

function showWindow() {
  if (!win) createWindow();
  else {
    win.show();
    win.focus();
  }
}

function createTray() {
  // Prefer the .ico on Windows (it carries the small sizes the tray needs);
  // fall back to the png, and bail quietly if neither loads.
  const ico = path.join(__dirname, "src", "icon.ico");
  const png = path.join(__dirname, "src", "icon.png");
  try {
    tray = new Tray(fs.existsSync(ico) ? ico : png);
  } catch {
    return;
  }
  tray.setToolTip("DerDieDas");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Show", click: showWindow },
      { label: "Quit", click: () => app.quit() },
    ])
  );
  tray.on("click", showWindow);
}

ipcMain.handle("lookup", (_e, word) => lookup.lookup(word));
ipcMain.on("close-window", () => win && win.hide());
ipcMain.on("toggle-pin", (_e, pinned) => win && win.setAlwaysOnTop(pinned));

app.whenReady().then(() => {
  lookup.load();
  createWindow();
  createTray();
  globalShortcut.register("Control+Alt+D", showWindow);
});

app.on("window-all-closed", (e) => {
  // Keep running in tray on Windows.
});

app.on("will-quit", () => globalShortcut.unregisterAll());
