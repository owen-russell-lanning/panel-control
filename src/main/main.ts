import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  protocol,
  type OpenDialogOptions,
  screen,
  Tray,
} from "electron";
import { readFileSync, watch, type FSWatcher } from "fs";
import * as path from "path";
import { ApplicationSettings, Layout, MusicCommand, SteamGame } from "../shared/types";
import { Services, type OsService } from "./services";

let services: Services | undefined;
let tray: Tray | undefined;
let mainWindow: BrowserWindow | undefined;
let discordAuthWindow: BrowserWindow | undefined;
let discordAuthWindowCompletion: Promise<void> | undefined;
let resolveDiscordAuthWindowCompletion: (() => void) | undefined;
let steamDialogWindow: BrowserWindow | undefined;
let steamDialogWindowCompletion: Promise<string | null> | undefined;
let resolveSteamDialogWindowCompletion: ((value: string | null) => void) | undefined;
let spotifyDialogWindow: BrowserWindow | undefined;
let spotifyDialogWindowCompletion: Promise<{ clientId: string | null; clientSecret: string | null } | null> | undefined;
let resolveSpotifyDialogWindowCompletion: ((value: { clientId: string | null; clientSecret: string | null } | null) => void) | undefined;
let rawgDialogWindow: BrowserWindow | undefined;
let rawgDialogWindowCompletion: Promise<string | null> | undefined;
let resolveRawgDialogWindowCompletion: ((value: string | null) => void) | undefined;
let rendererWatcher: FSWatcher | undefined;

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
}

process.on("SIGINT", () => app.quit());
process.on("SIGTERM", () => app.quit());

app.commandLine.appendSwitch("touch-events", "enabled");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "panel-background",
    privileges: {
      standard: true,
      secure: true,
      corsEnabled: true,
      supportFetchAPI: true,
      stream: true,
    },
  },
]);

app.on("second-instance", () => {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.showInactive();
});

if (process.env.PANEL_DEV === "1") {
  let reloadTimer: NodeJS.Timeout | undefined;
  rendererWatcher = watch(path.join(__dirname, ".."), (_event, filename) => {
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

function isSteamGame(value: unknown): value is SteamGame {
  return (
    typeof value === "object" &&
    value !== null &&
    "appId" in value &&
    typeof value.appId === "string" &&
    /^\d+$/.test(value.appId) &&
    "name" in value &&
    typeof value.name === "string" &&
    (!("steamUserId" in value) ||
      value.steamUserId === undefined ||
      (typeof value.steamUserId === "string" &&
        /^\d+$/.test(value.steamUserId)))
  );
}

function createWindow(osService?: OsService): BrowserWindow {
  const win = new BrowserWindow({
    ...(osService?.getBrowserWindowOptions() ?? {}),
    width: 1024,
    height: 720,
    show: false,
    frame: false,
    autoHideMenuBar: true,
    focusable: false,
    skipTaskbar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.setMenu(null);

  const devToolsEnabled = process.env.PANEL_DEV === "1" || process.argv.includes("--dev-tools");
  win.once("ready-to-show", () => win.showInactive());
  if (devToolsEnabled) {
    win.webContents.once("did-finish-load", () => {
      win.webContents.openDevTools({ mode: "detach" });
    });
  }

  void win.loadFile(path.join(__dirname, "..", "..", "index.html"));
  return win;
}

function createTray(window: BrowserWindow): Tray {
  const iconSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 22 22"><rect x="1" y="1" width="20" height="20" rx="4" fill="#3584e4"/><path d="M5 6h12v2H5zm0 4h12v2H5zm0 4h8v2H5z" fill="#fff"/></svg>';
  const icon =
    process.platform === "win32"
      ? nativeImage.createFromBuffer(
          Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAABYAAAAWCAYAAADEtGw7AAAAWUlEQVR42mNgoDXgktQ2UImeu9605cl/cjBIL8gMDEONaq69J9dQGAaZgWI4JS7F5nK4wdQyFIbpbzCpYOANHg3j0TAmPSgGn8GDP4xpVmzSrKCnWdVECwAAMblJcbOAgaAAAAAASUVORK5CYII=",
            "base64"
          )
        )
      : nativeImage.createFromDataURL(
          `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString("base64")}`
        );
  const appTray = new Tray(icon);
  appTray.setToolTip("Panel Control");
  appTray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: "Show Panel Control",
        click: () => {
          if (window.isMinimized()) {
            window.restore();
          }
          window.showInactive();
        },
      },
      { type: "separator" },
      {
        label: "Quit",
        click: () => app.quit(),
      },
    ])
  );
  appTray.on("click", () => {
    if (window.isMinimized()) {
      window.restore();
    }
    window.showInactive();
  });
  return appTray;
}

app.whenReady().then(async () => {
  protocol.handle("panel-background", async (request) => {
    const url = new URL(request.url);
    if (url.hostname !== "theme-background" || url.pathname !== "/image") {
      return new Response(null, { status: 404 });
    }

    const imagePath = getServices().themeBackground.getImagePath();
    if (!imagePath) {
      return new Response(null, { status: 404 });
    }

    return new Response(readFileSync(imagePath), {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=31536000, immutable",
        "Content-Type": "image/avif",
      },
    });
  });

  ipcMain.handle("os:ui-constants:get", () =>
    getServices().os.getUIConstants()
  );

  ipcMain.handle("settings:get", () => {
    return getServices().settings.getSettings();
  });

  ipcMain.handle(
    "settings:save",
    async (event, settings: ApplicationSettings) => {
      const services = getServices();
      const previous = services.settings.getSettings();

      let settingsToSave = { ...settings };
      if (
        settings.displayId !== undefined &&
        settings.displayId !== previous.displayId
      ) {
        const targetDisplay = screen
          .getAllDisplays()
          .find((d) => d.id === settings.displayId);
        if (targetDisplay) {
          settingsToSave = {
            ...settingsToSave,
            displayBounds: {
              x: targetDisplay.bounds.x,
              y: targetDisplay.bounds.y,
              width: targetDisplay.bounds.width,
              height: targetDisplay.bounds.height,
            },
          };
        }
      }

      services.settings.saveSettings({
        ...settingsToSave,
        gameMonitoringEnabledAppIds: previous.gameMonitoringEnabledAppIds,
        gameLaunchOptionsBackups: previous.gameLaunchOptionsBackups,
        excludedGameIds: previous.excludedGameIds,
      });

      if (
        settings.displayId !== undefined &&
        settings.displayId !== previous.displayId
      ) {
        const win = BrowserWindow.fromWebContents(event.sender);
        services.display.switchToDisplay(
          settings.displayId,
          win ?? undefined,
          settingsToSave.displayBounds
        );
      }

      if (settings.systemInfoPollSeconds !== previous.systemInfoPollSeconds) {
        services.pollRegistry.reload();
      }

      if (
        settings.runOnStartup !== undefined &&
        settings.runOnStartup !== previous.runOnStartup
      ) {
        await services.os.setRunOnStartup(settings.runOnStartup);
      }

      return services.settings.getSettings();
    }
  );

  ipcMain.handle("steam:api-key:get", () => {
    return getServices().settings.getSettings().steamApiKey ?? null;
  });

  ipcMain.handle("steam:api-key:set", (_event, apiKey: unknown) => {
    if (apiKey !== null && apiKey !== undefined && typeof apiKey !== "string") {
      throw new TypeError("Invalid Steam API key");
    }
    const services = getServices();
    const previous = services.settings.getSettings();
    services.settings.saveSettings({
      ...previous,
      steamApiKey: apiKey ?? undefined,
    });
    return services.settings.getSettings().steamApiKey ?? null;
  });

  ipcMain.handle("rawg:api-key:get", () => {
    return getServices().settings.getSettings().rawgApiKey ?? null;
  });

  ipcMain.handle("rawg:api-key:set", (_event, apiKey: unknown) => {
    if (apiKey !== null && apiKey !== undefined && typeof apiKey !== "string") {
      throw new TypeError("Invalid RAWG API key");
    }
    const services = getServices();
    const previous = services.settings.getSettings();
    services.settings.saveSettings({
      ...previous,
      rawgApiKey: apiKey ?? undefined,
    });
    return services.settings.getSettings().rawgApiKey ?? null;
  });

  ipcMain.handle("spotify:client-id:get", () => {
    return getServices().settings.getSettings().spotifyClientId ?? null;
  });

  ipcMain.handle("spotify:client-id:set", (_event, clientId: unknown) => {
    if (clientId !== null && clientId !== undefined && typeof clientId !== "string") {
      throw new TypeError("Invalid Spotify Client ID");
    }
    const services = getServices();
    const previous = services.settings.getSettings();
    services.settings.saveSettings({
      ...previous,
      spotifyClientId: clientId ?? undefined,
    });
    return services.settings.getSettings().spotifyClientId ?? null;
  });

  ipcMain.handle("spotify:client-secret:get", () => {
    return getServices().settings.getSettings().spotifyClientSecret ?? null;
  });

  ipcMain.handle("spotify:client-secret:set", (_event, clientSecret: unknown) => {
    if (clientSecret !== null && clientSecret !== undefined && typeof clientSecret !== "string") {
      throw new TypeError("Invalid Spotify Client Secret");
    }
    const services = getServices();
    const previous = services.settings.getSettings();
    services.settings.saveSettings({
      ...previous,
      spotifyClientSecret: clientSecret ?? undefined,
    });
    return services.settings.getSettings().spotifyClientSecret ?? null;
  });

  ipcMain.handle("spotify:artist-image:get", async (_event, artistName: unknown) => {
    if (typeof artistName !== "string" || artistName.length > 256) {
      throw new TypeError("Invalid artist name");
    }
    const services = getServices();
    if (!services.spotify.isConfigured()) {
      return null;
    }
    return services.spotify.getArtistImage(artistName);
  });

  ipcMain.handle("music-provider:artist-image:get", async (_event, providerId: unknown, artistName: unknown) => {
    if (typeof providerId !== "string" || typeof artistName !== "string") {
      throw new TypeError("Invalid arguments");
    }
    const services = getServices();
    const provider = services.musicProviders?.get(providerId);
    if (!provider || !provider.isConfigured()) {
      return null;
    }
    return provider.getArtistImage(artistName);
  });

  ipcMain.handle("music-provider:is-player", async (_event, providerId: unknown, playerName: unknown) => {
    if (typeof providerId !== "string") {
      throw new TypeError("Invalid provider ID");
    }
    const services = getServices();
    const provider = services.musicProviders?.get(providerId);
    if (!provider) {
      return false;
    }
    return provider.isPlayer(typeof playerName === "string" ? playerName : undefined);
  });

  ipcMain.handle("music-provider:configured", async () => {
    const services = getServices();
    const providers: Array<{ id: string; displayName: string; icon: string; configured: boolean }> = [];
    services.musicProviders?.forEach((provider) => {
      providers.push({
        icon: provider.icon,
        id: provider.id,
        displayName: provider.displayName,
        configured: provider.isConfigured(),
      });
    });
    return providers;
  });

  ipcMain.handle("display:list", () => {
    return getServices().display.getDisplays();
  });

  let isInputFocused = false;
  let suppressBlur = false;
  let isNativeDialogOpen = false;

  ipcMain.handle("window:set-focusable", (event, focusable: unknown) => {
    if (typeof focusable !== "boolean") {
      throw new TypeError("focusable must be a boolean");
    }
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) {
      return;
    }
    if (isNativeDialogOpen && !focusable) {
      return;
    }
    isInputFocused = focusable;
    if (typeof win.setFocusable === "function") {
      win.setFocusable(focusable);
    }
    if (focusable) {
      suppressBlur = true;
      win.focus();
      win.webContents.focus();
    } else if (win.isFocused()) {
      win.blur();
    }
  });

  ipcMain.handle("window:collapse", (event) => {
    const senderWindow = BrowserWindow.fromWebContents(event.sender);
    if (!senderWindow) {
      return;
    }
    senderWindow.hide();
  });

  ipcMain.handle("discord-mic:auth-window:open", async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender);
    if (!parent || parent.isDestroyed()) {
      throw new Error("Unable to open Discord authorization dialog");
    }
    if (discordAuthWindow && !discordAuthWindow.isDestroyed()) {
      discordAuthWindow.focus();
      await discordAuthWindowCompletion;
      return;
    }

    const authWindow = new BrowserWindow({
      width: 460,
      height: 500,
      parent,
      modal: true,
      show: false,
      focusable: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      autoHideMenuBar: true,
      title: "Connect Discord",
      webPreferences: {
        preload: path.join(__dirname, "discord-auth-preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    discordAuthWindow = authWindow;
    discordAuthWindowCompletion = new Promise<void>((resolve) => {
      resolveDiscordAuthWindowCompletion = resolve;
    });
    authWindow.setMenu(null);
    authWindow.once("ready-to-show", () => authWindow.show());
    authWindow.on("closed", () => {
      if (discordAuthWindow === authWindow) {
        discordAuthWindow = undefined;
        discordAuthWindowCompletion = undefined;
      }
      resolveDiscordAuthWindowCompletion?.();
      resolveDiscordAuthWindowCompletion = undefined;
    });
    const authPage = `<!doctype html>
      <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>Connect Discord</title>
        <style>
          :root { color-scheme: dark; font-family: system-ui, sans-serif; }
          body { margin: 0; padding: 28px; background: #0e0e12; color: #e6edf3; }
          h1 { margin: 0 0 16px; font-size: 1.35rem; }
          p { color: #aab3bd; line-height: 1.5; }
          label { display: block; margin: 20px 0 8px; }
          input { box-sizing: border-box; width: 100%; padding: 12px; border: 1px solid #444; border-radius: 6px; background: #17171c; color: inherit; font: inherit; user-select: text; }
          .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
          button { padding: 10px 16px; border: 0; border-radius: 6px; color: inherit; font: inherit; cursor: pointer; }
          button[type=submit] { background: #3584e4; }
          button[type=button] { background: #303038; }
          button:disabled { opacity: .6; cursor: wait; }
          #error { color: #ff7b72; }
        </style>
      </head>
      <body>
        <h1>Connect Discord</h1>
        <p>Enter your Discord application client ID and client secret. Both are stored encrypted on this device and used only for Discord authorization.</p>
        <p>If your app is not approved for RPC, add your Discord account as a tester in the Developer Portal.</p>
        <p>In the Developer Portal, add this OAuth2 redirect URL exactly: <code>http://127.0.0.1</code></p>
        <form id="form">
          <label for="clientId">Application client ID</label>
          <input id="clientId" type="text" inputmode="numeric" autocomplete="off" maxlength="32" pattern="[0-9]+" required autofocus>
          <label for="secret">Application client secret</label>
          <input id="secret" type="password" autocomplete="off" required>
          <p id="error" role="alert"></p>
          <div class="actions">
            <button type="button" id="cancel">Cancel</button>
            <button type="submit" id="submit">Authorize</button>
          </div>
        </form>
        <script>
          const form = document.getElementById("form");
          const clientIdInput = document.getElementById("clientId");
          const input = document.getElementById("secret");
          const submit = document.getElementById("submit");
          const error = document.getElementById("error");
          document.getElementById("cancel").addEventListener("click", () => window.discordAuth.close());
          form.addEventListener("submit", async (event) => {
            event.preventDefault();
            submit.disabled = true;
            submit.textContent = "Waiting for Discord...";
            error.textContent = "";
            try {
              await window.discordAuth.authorize(clientIdInput.value.trim(), input.value.trim());
              window.discordAuth.close();
            } catch (reason) {
              error.textContent = reason instanceof Error ? reason.message : String(reason);
              submit.disabled = false;
              submit.textContent = "Retry";
            }
          });
          window.addEventListener("DOMContentLoaded", () => input.focus());
        </script>
      </body>
      </html>`;
    try {
      await authWindow.loadURL(
        `data:text/html;charset=utf-8,${encodeURIComponent(authPage)}`
      );
    } catch (error) {
      if (!authWindow.isDestroyed()) {
        authWindow.close();
      }
      throw error;
    }
    await discordAuthWindowCompletion;
  });

  ipcMain.handle("steam:dialog:open", async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender);
    if (!parent || parent.isDestroyed()) {
      throw new Error("Unable to open Steam dialog");
    }
    if (steamDialogWindow && !steamDialogWindow.isDestroyed()) {
      steamDialogWindow.focus();
      return steamDialogWindowCompletion;
    }

    const dialogWindow = new BrowserWindow({
      width: 460,
      height: 380,
      parent,
      modal: true,
      show: false,
      focusable: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      autoHideMenuBar: true,
      title: "Enable Steam Integration",
      webPreferences: {
        preload: path.join(__dirname, "steam-dialog-preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    steamDialogWindow = dialogWindow;
    steamDialogWindowCompletion = new Promise<string | null>((resolve) => {
      resolveSteamDialogWindowCompletion = resolve;
    });
    dialogWindow.setMenu(null);
    dialogWindow.once("ready-to-show", () => dialogWindow.show());
    dialogWindow.on("closed", () => {
      if (steamDialogWindow === dialogWindow) {
        steamDialogWindow = undefined;
        steamDialogWindowCompletion = undefined;
      }
      resolveSteamDialogWindowCompletion?.(null);
      resolveSteamDialogWindowCompletion = undefined;
    });
    // Open links in default browser instead of new Electron window
    dialogWindow.webContents.setWindowOpenHandler((details) => {
      require("electron").shell.openExternal(details.url);
      return { action: "deny" };
    });
      const dialogPage = `<!doctype html>
        <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Enable Steam Integration</title>
          <style>
            :root { color-scheme: dark; font-family: system-ui, sans-serif; }
            body { margin: 0; padding: 28px; background: #0e0e12; color: #e6edf3; }
            h1 { margin: 0 0 16px; font-size: 1.35rem; }
            p { color: #aab3bd; line-height: 1.5; }
            label { display: block; margin: 20px 0 8px; }
            input { box-sizing: border-box; width: 100%; padding: 12px; border: 1px solid #444; border-radius: 6px; background: #17171c; color: inherit; font: inherit; user-select: text; }
            .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
            button { padding: 10px 16px; border: 0; border-radius: 6px; color: inherit; font: inherit; cursor: pointer; }
            button[type=submit] { background: #3584e4; }
            button[type=button] { background: #303038; }
            button:disabled { opacity: .6; cursor: wait; }
            a { color: #58a6ff; }
          </style>
        </head>
        <body>
          <h1>Enable Steam Integration</h1>
          <p>Get a Steam Web API key at <a href="https://steamcommunity.com/dev/apikey" target="_blank" rel="noopener noreferrer">steamcommunity.com/dev/apikey</a>. Once configured, Panel Control will look up Steam user names for game profiles instead of showing account IDs.</p>
          <form id="form">
            <label for="apiKey">Steam Web API key</label>
            <input id="apiKey" type="password" autocomplete="off" placeholder="Enter your Steam Web API key" autofocus>
            <div class="actions">
              <button type="button" id="cancel">Cancel</button>
              <button type="submit" id="submit" disabled>Enable</button>
            </div>
          </form>
          <script>
            const form = document.getElementById("form");
            const input = document.getElementById("apiKey");
            const submit = document.getElementById("submit");
            document.getElementById("cancel").addEventListener("click", () => window.steamDialog.close());
            input.addEventListener("input", () => { submit.disabled = !input.value.trim(); });
            form.addEventListener("submit", async (event) => {
              event.preventDefault();
              submit.disabled = true;
              submit.textContent = "Saving...";
              try {
                await window.steamDialog.save(input.value.trim() || null);
                window.steamDialog.close();
              } catch (error) {
                submit.disabled = false;
                submit.textContent = "Enable";
              }
            });
            window.addEventListener("DOMContentLoaded", () => input.focus());
          </script>
        </body>
        </html>`;
      try {
        await dialogWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(dialogPage)}`);
      } catch (error) {
        if (!dialogWindow.isDestroyed()) {
          dialogWindow.close();
        }
        throw error;
      }
    return steamDialogWindowCompletion;
  });

  ipcMain.handle("spotify:dialog:open", async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender);
    if (!parent || parent.isDestroyed()) {
      throw new Error("Unable to open Spotify dialog");
    }
    if (spotifyDialogWindow && !spotifyDialogWindow.isDestroyed()) {
      spotifyDialogWindow.focus();
      return spotifyDialogWindowCompletion;
    }

    const dialogWindow = new BrowserWindow({
      width: 460,
      height: 460,
      parent,
      modal: true,
      show: false,
      focusable: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      autoHideMenuBar: true,
      title: "Enable Spotify Integration",
      webPreferences: {
        preload: path.join(__dirname, "spotify-dialog-preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    spotifyDialogWindow = dialogWindow;
    spotifyDialogWindowCompletion = new Promise<{ clientId: string | null; clientSecret: string | null } | null>((resolve) => {
      resolveSpotifyDialogWindowCompletion = resolve;
    });
    dialogWindow.setMenu(null);
    dialogWindow.once("ready-to-show", () => dialogWindow.show());
    dialogWindow.on("closed", () => {
      if (spotifyDialogWindow === dialogWindow) {
        spotifyDialogWindow = undefined;
        spotifyDialogWindowCompletion = undefined;
      }
      resolveSpotifyDialogWindowCompletion?.(null);
      resolveSpotifyDialogWindowCompletion = undefined;
    });
    // Open links in default browser instead of new Electron window
    dialogWindow.webContents.setWindowOpenHandler((details) => {
      require("electron").shell.openExternal(details.url);
      return { action: "deny" };
    });
      const dialogPage = `<!doctype html>
        <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Enable Spotify Integration</title>
          <style>
            :root { color-scheme: dark; font-family: system-ui, sans-serif; }
            body { margin: 0; padding: 28px; background: #0e0e12; color: #e6edf3; }
            h1 { margin: 0 0 16px; font-size: 1.35rem; }
            p { color: #aab3bd; line-height: 1.5; }
            label { display: block; margin: 20px 0 8px; }
            input { box-sizing: border-box; width: 100%; padding: 12px; border: 1px solid #444; border-radius: 6px; background: #17171c; color: inherit; font: inherit; user-select: text; }
            .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
            button { padding: 10px 16px; border: 0; border-radius: 6px; color: inherit; font: inherit; cursor: pointer; }
            button[type=submit] { background: #3584e4; }
            button[type=button] { background: #303038; }
            button:disabled { opacity: .6; cursor: wait; }
            a { color: #58a6ff; }
          </style>
        </head>
        <body>
          <h1>Enable Spotify Integration</h1>
          <p>Create a Spotify application at <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener noreferrer">developer.spotify.com/dashboard</a>. When asked "Which API/SDKs are you planning to use?", select <strong>Web API</strong>. Add "http://127.0.0.1:8888/callback" as a Redirect URI in your app settings. Once configured, Panel Control will be able to access your Spotify playback.</p>
          <form id="form">
            <label for="clientId">Spotify Client ID</label>
            <input id="clientId" type="text" autocomplete="off" placeholder="Enter your Spotify Client ID" autofocus>
            <label for="clientSecret">Spotify Client Secret</label>
            <input id="clientSecret" type="password" autocomplete="off" placeholder="Enter your Spotify Client Secret">
            <div class="actions">
              <button type="button" id="cancel">Cancel</button>
              <button type="submit" id="submit" disabled>Enable</button>
            </div>
          </form>
          <script>
            const form = document.getElementById("form");
            const clientIdInput = document.getElementById("clientId");
            const clientSecretInput = document.getElementById("clientSecret");
            const submit = document.getElementById("submit");
            document.getElementById("cancel").addEventListener("click", () => window.spotifyDialog.close());
            const checkValid = () => { submit.disabled = !clientIdInput.value.trim() || !clientSecretInput.value.trim(); };
            clientIdInput.addEventListener("input", checkValid);
            clientSecretInput.addEventListener("input", checkValid);
            form.addEventListener("submit", async (event) => {
              event.preventDefault();
              submit.disabled = true;
              submit.textContent = "Saving...";
              try {
                await window.spotifyDialog.save(clientIdInput.value.trim() || null, clientSecretInput.value.trim() || null);
                window.spotifyDialog.close();
              } catch (error) {
                submit.disabled = true;
                submit.textContent = "Enable";
              }
            });
            window.addEventListener("DOMContentLoaded", () => clientIdInput.focus());
          </script>
        </body>
        </html>`;
      try {
        await dialogWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(dialogPage)}`);
      } catch (error) {
        if (!dialogWindow.isDestroyed()) {
          dialogWindow.close();
        }
        throw error;
      }
    return spotifyDialogWindowCompletion;
  });

  ipcMain.handle("steam:dialog:save", async (event, apiKey: unknown) => {
    if (
      steamDialogWindow &&
      !steamDialogWindow.isDestroyed() &&
      event.sender === steamDialogWindow.webContents
    ) {
      if (apiKey !== null && apiKey !== undefined && typeof apiKey !== "string") {
        throw new TypeError("Invalid Steam API key");
      }
      const services = getServices();
      const previous = services.settings.getSettings();
      services.settings.saveSettings({
        ...previous,
        steamApiKey: apiKey ?? undefined,
      });
      const savedKey = services.settings.getSettings().steamApiKey ?? null;
      resolveSteamDialogWindowCompletion?.(savedKey);
      steamDialogWindow.close();
      return savedKey;
    }
    throw new Error("Invalid dialog");
  });

  ipcMain.handle("spotify:dialog:save", async (event, clientId: unknown, clientSecret: unknown) => {
    if (
      spotifyDialogWindow &&
      !spotifyDialogWindow.isDestroyed() &&
      event.sender === spotifyDialogWindow.webContents
    ) {
      if (clientId !== null && clientId !== undefined && typeof clientId !== "string") {
        throw new TypeError("Invalid Spotify Client ID");
      }
      if (clientSecret !== null && clientSecret !== undefined && typeof clientSecret !== "string") {
        throw new TypeError("Invalid Spotify Client Secret");
      }
      const services = getServices();
      const previous = services.settings.getSettings();
      services.settings.saveSettings({
        ...previous,
        spotifyClientId: clientId ?? undefined,
        spotifyClientSecret: clientSecret ?? undefined,
      });
      const savedClientId = services.settings.getSettings().spotifyClientId ?? null;
      const savedClientSecret = services.settings.getSettings().spotifyClientSecret ?? null;
      resolveSpotifyDialogWindowCompletion?.({ clientId: savedClientId, clientSecret: savedClientSecret });
      spotifyDialogWindow.close();
      return { clientId: savedClientId, clientSecret: savedClientSecret };
    }
    throw new Error("Invalid dialog");
  });

  ipcMain.handle("rawg:dialog:open", async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender);
    if (!parent || parent.isDestroyed()) {
      throw new Error("Unable to open RAWG dialog");
    }
    if (rawgDialogWindow && !rawgDialogWindow.isDestroyed()) {
      rawgDialogWindow.focus();
      return rawgDialogWindowCompletion;
    }

    const dialogWindow = new BrowserWindow({
      width: 460,
      height: 380,
      parent,
      modal: true,
      show: false,
      focusable: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      autoHideMenuBar: true,
      title: "Enable RAWG Integration",
      webPreferences: {
        preload: path.join(__dirname, "rawg-dialog-preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });
    rawgDialogWindow = dialogWindow;
    rawgDialogWindowCompletion = new Promise<string | null>((resolve) => {
      resolveRawgDialogWindowCompletion = resolve;
    });
    dialogWindow.setMenu(null);
    dialogWindow.once("ready-to-show", () => dialogWindow.show());
    dialogWindow.on("closed", () => {
      if (rawgDialogWindow === dialogWindow) {
        rawgDialogWindow = undefined;
        rawgDialogWindowCompletion = undefined;
      }
      resolveRawgDialogWindowCompletion?.(null);
      resolveRawgDialogWindowCompletion = undefined;
    });
    // Open links in default browser instead of new Electron window
    dialogWindow.webContents.setWindowOpenHandler((details) => {
      require("electron").shell.openExternal(details.url);
      return { action: "deny" };
    });
      const dialogPage = `<!doctype html>
        <html lang="en">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Enable RAWG Integration</title>
          <style>
            :root { color-scheme: dark; font-family: system-ui, sans-serif; }
            body { margin: 0; padding: 28px; background: #0e0e12; color: #e6edf3; }
            h1 { margin: 0 0 16px; font-size: 1.35rem; }
            p { color: #aab3bd; line-height: 1.5; }
            label { display: block; margin: 20px 0 8px; }
            input { box-sizing: border-box; width: 100%; padding: 12px; border: 1px solid #444; border-radius: 6px; background: #17171c; color: inherit; font: inherit; user-select: text; }
            .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
            button { padding: 10px 16px; border: 0; border-radius: 6px; color: inherit; font: inherit; cursor: pointer; }
            button[type=submit] { background: #3584e4; }
            button[type=button] { background: #303038; }
            button:disabled { opacity: .6; cursor: wait; }
            a { color: #58a6ff; }
          </style>
        </head>
        <body>
          <h1>Enable RAWG Integration</h1>
          <p>Get a RAWG API key at <a href="https://rawg.io/apidocs" target="_blank" rel="noopener noreferrer">rawg.io/apidocs</a>. Once configured, Panel Control will fetch artwork for non-Steam games like Minecraft.</p>
          <form id="form">
            <label for="apiKey">RAWG API Key</label>
            <input id="apiKey" type="text" autocomplete="off" placeholder="Enter your RAWG API key" autofocus>
            <div class="actions">
              <button type="button" id="cancel">Cancel</button>
              <button type="submit" id="submit" disabled>Enable</button>
            </div>
          </form>
          <script>
            const form = document.getElementById("form");
            const input = document.getElementById("apiKey");
            const submit = document.getElementById("submit");
            document.getElementById("cancel").addEventListener("click", () => window.rawgDialog.close());
            input.addEventListener("input", () => { submit.disabled = !input.value.trim(); });
            form.addEventListener("submit", async (event) => {
              event.preventDefault();
              submit.disabled = true;
              submit.textContent = "Saving...";
              try {
                await window.rawgDialog.save(input.value.trim() || null);
                window.rawgDialog.close();
              } catch (error) {
                submit.disabled = false;
                submit.textContent = "Enable";
              }
            });
            window.addEventListener("DOMContentLoaded", () => input.focus());
          </script>
        </body>
        </html>`;
      try {
        await dialogWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(dialogPage)}`);
      } catch (error) {
        if (!dialogWindow.isDestroyed()) {
          dialogWindow.close();
        }
        throw error;
      }
    return rawgDialogWindowCompletion;
  });

  ipcMain.handle("rawg:dialog:save", async (event, apiKey: unknown) => {
    if (
      rawgDialogWindow &&
      !rawgDialogWindow.isDestroyed() &&
      event.sender === rawgDialogWindow.webContents
    ) {
      if (apiKey !== null && apiKey !== undefined && typeof apiKey !== "string") {
        throw new TypeError("Invalid RAWG API key");
      }
      const services = getServices();
      const previous = services.settings.getSettings();
      services.settings.saveSettings({
        ...previous,
        rawgApiKey: apiKey ?? undefined,
      });
      const savedKey = services.settings.getSettings().rawgApiKey ?? null;
      resolveRawgDialogWindowCompletion?.(savedKey);
      rawgDialogWindow.close();
      return savedKey;
    }
    throw new Error("Invalid dialog");
  });

  ipcMain.on("rawg:dialog:close", (event) => {
    if (
      rawgDialogWindow &&
      !rawgDialogWindow.isDestroyed() &&
      event.sender === rawgDialogWindow.webContents
    ) {
      rawgDialogWindow.close();
    }
  });

  ipcMain.on("steam:dialog:close", (event) => {
    if (
      steamDialogWindow &&
      !steamDialogWindow.isDestroyed() &&
      event.sender === steamDialogWindow.webContents
    ) {
      steamDialogWindow.close();
    }
  });

  ipcMain.on("spotify:dialog:close", (event) => {
    if (
      spotifyDialogWindow &&
      !spotifyDialogWindow.isDestroyed() &&
      event.sender === spotifyDialogWindow.webContents
    ) {
      spotifyDialogWindow.close();
    }
  });

  ipcMain.handle("desktop-background:get", () => {
    return getServices().desktopBackground.getDataUrl();
  });

  ipcMain.handle("theme-background:get", () => {
    return getServices().themeBackground.getImageUrl();
  });

  ipcMain.handle("theme-background:select", async () => {
    const dialogOptions: OpenDialogOptions = {
      title: "Choose theme background",
      properties: ["openFile"],
      filters: [
        {
          name: "Images",
          extensions: ["png", "jpg", "jpeg", "webp", "bmp", "gif", "avif"],
        },
      ],
    };
    const owner = mainWindow && !mainWindow.isDestroyed()
      ? mainWindow
      : undefined;
    const wasVisible = owner?.isVisible() ?? false;
    const wasInputFocused = isInputFocused;
    isNativeDialogOpen = true;
    if (owner && wasVisible) {
      owner.hide();
    }

    let result;
    try {
      result = await dialog.showOpenDialog(dialogOptions);
    } finally {
      isNativeDialogOpen = false;
      if (owner && !owner.isDestroyed() && wasVisible) {
        isInputFocused = wasInputFocused;
        if (wasInputFocused) {
          suppressBlur = true;
          owner.setFocusable(true);
          owner.show();
          owner.focus();
        } else {
          owner.setFocusable(false);
          owner.showInactive();
        }
      }
    }
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    try {
      return await getServices().themeBackground.saveImage(result.filePaths[0]);
    } catch (error) {
      getServices().logger.error("Unable to save selected theme background", error);
      throw error;
    }
  });

  ipcMain.handle("theme-background:clear", () => {
    getServices().themeBackground.clear();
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

  ipcMain.handle("system:volume:get", () => {
    return getServices().os.getMasterVolume();
  });

  ipcMain.handle("system:volume:set", (_event, volumePercent: unknown) => {
    if (
      typeof volumePercent !== "number" ||
      !Number.isFinite(volumePercent) ||
      volumePercent < 0 ||
      volumePercent > 100
    ) {
      throw new TypeError("Volume must be between 0 and 100");
    }
    return getServices().os.setMasterVolume(volumePercent);
  });

  ipcMain.handle("system:audio-applications:get", () => {
    return getServices().os.getAudioApplications();
  });

  ipcMain.handle(
    "system:audio-application-volume:set",
    (_event, id: unknown, volumePercent: unknown) => {
      if (
        typeof id !== "string" ||
        !/^(?:pid:\d+|sinks:\d+(?:,\d+)*)$/.test(id) ||
        typeof volumePercent !== "number" ||
        !Number.isFinite(volumePercent) ||
        volumePercent < 0 ||
        volumePercent > 100
      ) {
        throw new TypeError("Invalid application volume request");
      }
      return getServices().os.setAudioApplicationVolume(id, volumePercent);
    }
  );

  ipcMain.handle("app:metrics:get", () => {
    return getServices().selfMetrics.getSelfMetrics();
  });

  ipcMain.handle("game:current:get", () => {
    return getServices().game.getCurrentGame();
  });

  ipcMain.handle("game:background-artwork:get", (_event, appId: unknown) => {
    if (typeof appId !== "string" || appId.length === 0) {
      throw new TypeError("Invalid game identifier");
    }
    return getServices().game.getGameBackgroundArtwork(appId);
  });

  ipcMain.handle("game:artwork-cache:clear", () => {
    getServices().game.getArtworkService().clearCache();
  });

  ipcMain.handle("music:current:get", () => {
    return getServices().music.getCurrentTrack();
  });

  ipcMain.handle(
    "music:command",
    (_event, command: MusicCommand, player?: string) => {
      getServices().music.sendCommand(command, player);
    }
  );

  ipcMain.handle("log", (_event, level: string, ...args: unknown[]) => {
    const timestamp = new Date().toISOString();
    const prefix = `[PanelControl ${timestamp}]`;
    if (level === "error") {
      console.error(prefix, ...args);
    } else if (level === "warn") {
      console.warn(prefix, ...args);
    } else {
      console.log(prefix, ...args);
    }
  });

  ipcMain.handle("discord-mic:state:get", () => {
    return getServices().discordMic.getVoiceState();
  });

  ipcMain.handle("discord-mic:status:get", () => {
    return getServices().discordMic.getIntegrationStatus();
  });

  ipcMain.handle("discord-mic:call:get", () => {
    return getServices().discordMic.getCurrentCall();
  });

  ipcMain.handle("discord-mic:authorize", (event, clientId: unknown, clientSecret: unknown) => {
    if (
      !discordAuthWindow ||
      discordAuthWindow.isDestroyed() ||
      event.sender !== discordAuthWindow.webContents
    ) {
      throw new Error("Discord authorization must use the native dialog");
    }
    if (
      typeof clientId !== "string" ||
      !/^\d{1,32}$/.test(clientId.trim())
    ) {
      throw new TypeError("Invalid Discord application client ID");
    }
    if (
      typeof clientSecret !== "string" ||
      clientSecret.length > 256
    ) {
      throw new TypeError("Invalid Discord application client secret");
    }
    return getServices().discordMic.authorize(clientId, clientSecret);
  });

  ipcMain.on("discord-mic:auth-window:close", (event) => {
    if (
      discordAuthWindow &&
      !discordAuthWindow.isDestroyed() &&
      event.sender === discordAuthWindow.webContents
    ) {
      discordAuthWindow.close();
    }
  });

  ipcMain.handle("discord-mic:disconnect", () => {
    getServices().discordMic.disconnect();
  });

  ipcMain.handle("discord-mic:toggle", () => {
    return getServices().discordMic.toggleMicrophone();
  });

  ipcMain.handle("discord-mic:deafen:toggle", () => {
    return getServices().discordMic.toggleDeafen();
  });

  ipcMain.handle("game:steam:list", () => {
    const services = getServices();
    const apiKey = services.settings.getSettings().steamApiKey ?? null;
    services.logger.info(
      `Fetching Steam game installs ${apiKey ? "with API key" : "without API key"}`
    );
    return services.game.listInstalledSteamGames();
  });

  ipcMain.handle("game:monitoring-helper:get", () => {
    return getServices().os.getMonitoringHelperStatus();
  });

  ipcMain.handle(
    "game:monitoring-enabled:set",
    (_event, game: unknown, enabled: unknown) => {
      if (!isSteamGame(game) || typeof enabled !== "boolean") {
        throw new TypeError("Invalid game monitoring setting");
      }
      return getServices().game.setGameMonitoringEnabled(game, enabled);
    }
  );

  ipcMain.handle(
    "game:excluded:set",
    (_event, game: unknown, excluded: unknown) => {
      if (!isSteamGame(game) || typeof excluded !== "boolean") {
        throw new TypeError("Invalid game exclusion setting");
      }
      return getServices().game.setSteamGameExcluded(game, excluded);
    }
  );

  ipcMain.handle("game:misc:list", () => {
    return getServices().game.listMiscGames();
  });

  ipcMain.handle(
    "game:misc-monitoring-enabled:set",
    (_event, id: unknown, enabled: unknown) => {
      if (typeof id !== "string" || typeof enabled !== "boolean") {
        throw new TypeError("Invalid misc game monitoring setting");
      }
      const services = getServices();
      // Update the enabled IDs in settings
      const settings = services.settings.getSettings();
      const enabledIds: Set<string> = new Set(
        settings.gameMonitoringEnabledAppIds ?? []
      );
      if (enabled) {
        const key = `non-steam:${id}`;
        enabledIds.add(key);
      } else {
        const key = `non-steam:${id}`;
        enabledIds.delete(key);
      }
      services.settings.saveSettings({
        ...settings,
        gameMonitoringEnabledAppIds: Array.from(enabledIds),
      });
      return undefined;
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

  services = new Services();
  const window = createWindow(services.os);
  mainWindow = window;
  if (process.platform === "linux" || process.platform === "win32") {
    tray = createTray(window);
  }
  try {
    await services.init();
  } catch (error) {
    services.logger.error("Failed to ensure dependencies; shutting down", error);
    app.quit();
    return;
  }
  window.on("focus", () => {
    suppressBlur = false;
    if (!isInputFocused && !isNativeDialogOpen) {
      window.blur();
    }
  });
  window.on("blur", () => {
    if (suppressBlur || isNativeDialogOpen) {
      return;
    }
    isInputFocused = false;
    if (typeof window.setFocusable === "function") {
      window.setFocusable(false);
    }
  });
  window.on("hide", () => {
    isInputFocused = false;
    if (typeof window.setFocusable === "function") {
      window.setFocusable(false);
    }
    services?.pollRegistry.setPaused(true);
  });
  window.on("minimize", () => {
    isInputFocused = false;
    if (typeof window.setFocusable === "function") {
      window.setFocusable(false);
    }
    services?.pollRegistry.setPaused(true);
  });
  window.on("show", () => services?.pollRegistry.setPaused(false));
  window.on("restore", () => services?.pollRegistry.setPaused(false));
  await services.init();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(services?.os);
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  rendererWatcher?.close();
  rendererWatcher = undefined;
  tray?.destroy();
  tray = undefined;
  services?.pollRegistry.stop();
  services?.game.stop();
  services?.discordMic.stop();
});
