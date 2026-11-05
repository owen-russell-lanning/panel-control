import { app, BrowserWindow, ipcMain, Menu, nativeImage, Tray } from "electron";
import { readFileSync, watch } from "fs";
import * as path from "path";
import { ApplicationSettings, Layout } from "./types";
import { imageBufferToDataUrl } from "./utils";
import { Services } from "./services";

let services: Services | undefined;
let tray: Tray | undefined;
let mainWindow: BrowserWindow | undefined;

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
}

app.on("second-instance", () => {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
});

if (process.env.PANEL_DEV === "1") {
  let reloadTimer: NodeJS.Timeout | undefined;
  watch(__dirname, (_event, filename) => {
    if (!filename?.startsWith("renderer.bundle.")) {
      return;
    }
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed()) {
          win.webContents.reload();
        }
      }
    }, 100);
  });
}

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
    focusable: process.platform === "linux" ? false : true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.setMenu(null);

  win.once("ready-to-show", () => win.show());
  if (process.env.PANEL_DEV === "1") {
    win.webContents.once("did-finish-load", () => {
      win.webContents.openDevTools({ mode: "detach" });
    });
  }

  void win.loadFile(path.join(__dirname, "..", "index.html"));
  return win;
}

function createTray(window: BrowserWindow): Tray {
  const iconSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22"><rect x="1" y="1" width="20" height="20" rx="4" fill="#3584e4"/><path d="M5 6h12v2H5zm0 4h12v2H5zm0 4h8v2H5z" fill="#fff"/></svg>';
  const icon = nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString("base64")}`
  );
  const appTray = new Tray(icon);
  appTray.setToolTip("Panel Control");
  appTray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: "Show Panel Control",
        click: () => window.show(),
      },
      { type: "separator" },
      {
        label: "Quit",
        click: () => app.quit(),
      },
    ])
  );
  appTray.on("click", () => window.show());
  return appTray;
}

app.whenReady().then(async () => {
  ipcMain.handle("settings:get", () => {
    return getServices().settings.getSettings();
  });

  ipcMain.handle(
    "settings:save",
    (event, settings: ApplicationSettings) => {
      const services = getServices();
      const previous = services.settings.getSettings();
      services.settings.saveSettings({
        ...settings,
        gameMonitoringEnabledAppIds: previous.gameMonitoringEnabledAppIds,
        gameLaunchOptionsBackups: previous.gameLaunchOptionsBackups,
      });

      if (
        settings.displayId !== undefined &&
        settings.displayId !== previous.displayId
      ) {
        const win = BrowserWindow.fromWebContents(event.sender);
        services.display.switchToDisplay(settings.displayId, win ?? undefined);
      }

      if (settings.systemInfoPollSeconds !== previous.systemInfoPollSeconds) {
        services.pollRegistry.reload();
      }

      return services.settings.getSettings();
    }
  );

  ipcMain.handle("display:list", () => {
    return getServices().display.getDisplays();
  });

  ipcMain.handle("window:collapse", (event) => {
    const senderWindow = BrowserWindow.fromWebContents(event.sender);
    if (!senderWindow) {
      return;
    }
    senderWindow.hide();
  });

  ipcMain.handle("desktop-background:get", () => {
    const backgroundPath = getServices().os.getDesktopBackgroundPath();
    if (!backgroundPath) {
      return null;
    }
    try {
      return imageBufferToDataUrl(readFileSync(backgroundPath));
    } catch (error) {
      getServices().logger.warn(
        `Failed to read desktop background at ${backgroundPath}: ${error}`
      );
      return null;
    }
  });

  ipcMain.handle("system:disks", () => {
    return getServices().systemMetrics.getDiskUsages();
  });

  ipcMain.handle("system:gpus", () => {
    return getServices().systemMetrics.getGpus();
  });

  ipcMain.handle("system:metrics:get", () => {
    return getServices().systemMetrics.getSystemMetrics();
  });

  ipcMain.handle("app:metrics:get", () => {
    return getServices().selfMetrics.getSelfMetrics();
  });

  ipcMain.handle("game:current:get", () => {
    return getServices().game.getCurrentGame();
  });

  ipcMain.handle("game:background-artwork:get", (_event, appId: unknown) => {
    if (typeof appId !== "string" || !/^\d+$/.test(appId)) {
      throw new TypeError("Invalid game AppID");
    }
    return getServices().game.getGameBackgroundArtwork(appId);
  });

  ipcMain.handle("music:current:get", () => {
    return getServices().music.getCurrentTrack();
  });

  ipcMain.handle(
    "music:command",
    (_event, command: "playPause" | "next" | "previous") => {
      getServices().music.sendCommand(command);
    }
  );

  ipcMain.handle("game:steam:list", () => {
    return getServices().game.listInstalledSteamGames();
  });

  ipcMain.handle("game:monitoring-helper:get", () => {
    return getServices().os.getMonitoringHelperStatus();
  });

  ipcMain.handle(
    "game:monitoring-enabled:set",
    (_event, appId: unknown, enabled: unknown) => {
      if (
        typeof appId !== "string" ||
        !/^\d+$/.test(appId) ||
        typeof enabled !== "boolean"
      ) {
        throw new TypeError("Invalid game monitoring setting");
      }
      return getServices().game.setGameMonitoringEnabled(appId, enabled);
    }
  );

  ipcMain.handle("poll:active-segment-types", (_event, types: string[]) => {
    getServices().pollRegistry.setSegmentNeeds(types);
  });

  ipcMain.handle("layout:list", () => {
    return getServices().layouts.getLayouts();
  });

  ipcMain.handle("layout:get", (_event, id: string) => {
    return getServices().layouts.getLayout(id);
  });

  ipcMain.handle("layout:save", (_event, layout: Layout) => {
    return getServices().layouts.saveLayout(layout);
  });

  ipcMain.handle("layout:delete", (_event, id: string) => {
    getServices().layouts.deleteLayout(id);
  });

  const window = createWindow();
  mainWindow = window;
  if (process.platform === "linux") {
    tray = createTray(window);
  }
  services = new Services();
  window.on("hide", () => services?.pollRegistry.setPaused(true));
  window.on("minimize", () => services?.pollRegistry.setPaused(true));
  window.on("show", () => services?.pollRegistry.setPaused(false));
  window.on("restore", () => services?.pollRegistry.setPaused(false));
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

app.on("before-quit", () => {
  tray?.destroy();
  tray = undefined;
  services?.game.stop();
});
