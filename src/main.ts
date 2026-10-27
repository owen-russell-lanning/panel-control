import { app, BrowserWindow } from "electron";
import * as path from "path";
import { Services } from "./services";

let services: Services | undefined;

export function getServices(): Services {
  if (!services) {
    throw new Error("Services have not been initialized yet");
  }
  return services;
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1024,
    height: 720,
    show: false,
    frame: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.setMenu(null);

  win.once("ready-to-show", () => win.show());

  void win.loadFile(path.join(__dirname, "..", "index.html"));
  return win;
}

app.whenReady().then(async () => {
  createWindow();
  services = new Services();
  await services.init();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
