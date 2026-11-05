import { execFileSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as winston from "winston";
import { BrowserWindow } from "electron";
import { CurrentGame, InstalledSteamGame, SteamGame } from "../types";
import { GameFpsService } from "./game-fps.service";
import { OsService } from "./os.service";
import { SettingsService } from "./settings.service";

interface SteamInstall {
  path: string;
  appId: string;
  name: string;
}

export class GameService {
  private steamInstalls: SteamInstall[] | undefined;
  private steamInstallsExpiresAt = 0;
  private readonly steamGameIcons = new Map<string, string | undefined>();
  private readonly fpsService: GameFpsService;

  constructor(
    private readonly osService: OsService,
    private readonly settingsService: SettingsService,
    public readonly logger: winston.Logger
  ) {
    this.fpsService = new GameFpsService(
      logger.child({ service: "GameFpsService" })
    );
  }

  public getCurrentGame(): CurrentGame | null {
    return this.detectCurrentGame(false);
  }

  public broadcast(): void {
    this.broadcastCurrentGame(false);
  }

  public broadcastPerformance(): void {
    this.broadcastCurrentGame(true);
  }

  private broadcastCurrentGame(includePerformance: boolean): void {
    const currentGame = this.detectCurrentGame(includePerformance);
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send("game:current", currentGame);
      }
    }
  }

  public stop(): void {
    this.fpsService.stop();
  }

  public listInstalledSteamGames(): InstalledSteamGame[] {
    const settings = this.settingsService.getSettings();
    const enabledAppIds = new Set(
      settings.gameMonitoringEnabledAppIds ?? []
    );
    const games = this.getSteamInstalls().map(({ appId, name }) => ({
      appId,
      name,
    }));
    const monitoredGames = new Set(
      this.osService
        .getGamesWithMonitoringInstalled(games)
        .map(({ appId }) => appId)
    );
    return games
      .map((game) => ({
        ...game,
        iconDataUrl: this.getSteamGameIconDataUrl(game.appId),
        monitoringEnabled: enabledAppIds.has(game.appId),
        monitoringConfigured: monitoredGames.has(game.appId),
      }))
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  public setGameMonitoringEnabled(
    appId: string,
    enabled: boolean
  ): InstalledSteamGame[] {
    const install = this.getSteamInstalls().find(
      (candidate) => candidate.appId === appId
    );
    if (!install) {
      throw new Error(`Steam game ${appId} is not installed`);
    }

    const settings = this.settingsService.getSettings();
    const enabledAppIds = new Set(
      settings.gameMonitoringEnabledAppIds ?? []
    );
    const launchOptionsBackups = { ...settings.gameLaunchOptionsBackups };
    const restoreOptions = launchOptionsBackups[appId];
    const originalOptions = this.osService.setGameMonitoring(
      install,
      enabled,
      restoreOptions
    );
    if (enabled && originalOptions !== undefined) {
      launchOptionsBackups[appId] = originalOptions;
    } else if (!enabled) {
      delete launchOptionsBackups[appId];
    }

    if (enabled) {
      enabledAppIds.add(appId);
    } else {
      enabledAppIds.delete(appId);
    }
    this.settingsService.saveSettings({
      ...settings,
      gameMonitoringEnabledAppIds: Array.from(enabledAppIds),
      gameLaunchOptionsBackups: launchOptionsBackups,
    });
    return this.listInstalledSteamGames();
  }

  private detectCurrentGame(includeFps: boolean): CurrentGame | null {
    const app = this.osService.getFullscreenApp();
    if (app) {
      const steamGame = this.findSteamGame(app.executablePath);
      if (steamGame) {
        return this.createCurrentGame(app, steamGame, includeFps);
      }
    }

    const runningSteamGame =
      process.platform === "linux"
        ? this.findRunningSteamGame(includeFps)
        : null;
    if (!runningSteamGame && includeFps) {
      this.fpsService.stop();
    }
    return (
      runningSteamGame ??
      (app
        ? { app, steamGame: null, fps: null, frameTimeSamples: [] }
        : null)
    );
  }

  private findSteamGame(executablePath: string): SteamGame | null {
    const installs = this.getSteamInstalls();
    const normalizedExecutablePath = this.normalizePath(executablePath);
    const install = installs.find(({ path: installPath }) =>
      normalizedExecutablePath.startsWith(
        `${this.normalizePath(installPath)}${path.sep}`
      )
    );
    if (install) {
      return { appId: install.appId, name: install.name };
    }
    return null;
  }

  private findRunningSteamGame(includeFps: boolean): CurrentGame | null {
    const installs = this.getSteamInstalls();
    if (installs.length === 0) {
      return null;
    }

    const installsById = new Map(
      installs.map((install) => [install.appId, install])
    );
    let processIds: string[];
    try {
      processIds = fs.readdirSync("/proc");
    } catch (error) {
      this.logger.debug(`Unable to enumerate running processes: ${error}`);
      return null;
    }

    for (const processIdText of processIds) {
      if (!/^\d+$/.test(processIdText)) {
        continue;
      }
      const processPath = `/proc/${processIdText}`;
      let executablePath: string;
      try {
        executablePath = fs.readlinkSync(path.join(processPath, "exe"));
      } catch {
        continue;
      }

      const pathMatch = this.findSteamGame(executablePath);
      let steamAppId: string | undefined;
      try {
        const environment = fs
          .readFileSync(path.join(processPath, "environ"))
          .toString("utf-8");
        steamAppId = environment
          .split("\0")
          .map((entry) =>
            /^(?:STEAM_COMPAT_APP_ID|SteamAppId|SteamGameId)=(\d+)$/.exec(
              entry
            )?.[1]
          )
          .find((appId) => appId && installsById.has(appId));
      } catch {
        if (!pathMatch) {
          continue;
        }
      }

      if (pathMatch && steamAppId && pathMatch.appId !== steamAppId) {
        continue;
      }

      const install = pathMatch
        ? installsById.get(pathMatch.appId)
        : steamAppId
          ? installsById.get(steamAppId)
          : undefined;
      if (!install) {
        continue;
      }

      let processName = path.basename(executablePath);
      if (!pathMatch) {
        const gameProcessName = this.findGameExecutableProcessName(
          install.path,
          processPath
        );
        if (!gameProcessName) {
          continue;
        }
        processName = gameProcessName;
      }

      const currentGame = this.createCurrentGame(
        {
          processId: Number(processIdText),
          processName,
          executablePath,
          windowTitle: "",
          steamAppId: steamAppId ?? install.appId,
        },
        { appId: install.appId, name: install.name },
        includeFps
      );
      return currentGame;
    }

    return null;
  }

  private findGameExecutableProcessName(
    installPath: string,
    processPath: string
  ): string | null {
    let processNames: string[];
    try {
      processNames = [
        fs.readFileSync(path.join(processPath, "comm"), "utf-8").trim(),
      ];
    } catch (error) {
      this.logger.debug(
        `Unable to read game process name in ${processPath}: ${error}`
      );
      return null;
    }

    try {
      processNames.push(
        ...fs
          .readFileSync(path.join(processPath, "cmdline"))
          .toString("utf-8")
          .split("\0")
      );
    } catch (error) {
      this.logger.debug(
        `Unable to read game process command line in ${processPath}: ${error}`
      );
    }

    processNames = processNames
      .filter(Boolean)
      .map((processName) =>
        path.posix.basename(processName.replace(/\\/g, "/")).toLowerCase()
      );

    try {
      return (
        fs
          .readdirSync(installPath, { withFileTypes: true })
          .find(
            (entry) =>
              entry.isFile() &&
              processNames.includes(entry.name.toLowerCase())
          )?.name ?? null
      );
    } catch (error) {
      this.logger.debug(
        `Unable to verify game executable in ${installPath}: ${error}`
      );
      return null;
    }
  }

  private createCurrentGame(
    app: CurrentGame["app"],
    steamGame: SteamGame,
    includeFps = false
  ): CurrentGame {
    const fpsEnabled = (
      this.settingsService.getSettings().gameMonitoringEnabledAppIds ?? []
    ).includes(steamGame.appId);
    if (!fpsEnabled) {
      this.fpsService.stop();
    }
    const metrics =
      includeFps && fpsEnabled
        ? this.fpsService.getMetrics(app, steamGame.name)
        : { fps: null, frameTimeSamples: [] };
    return {
      app,
      steamGame: {
        ...steamGame,
        iconDataUrl: this.getSteamGameIconDataUrl(steamGame.appId),
      },
      ...metrics,
    };
  }

  private getSteamInstalls(): SteamInstall[] {
    if (this.steamInstalls && Date.now() < this.steamInstallsExpiresAt) {
      return this.steamInstalls;
    }

    const installs: SteamInstall[] = [];
    for (const steamPath of this.getSteamPaths()) {
      const libraries = new Set([steamPath]);
      const libraryFoldersPath = path.join(
        steamPath,
        "steamapps",
        "libraryfolders.vdf"
      );
      try {
        const libraryFolders = fs.readFileSync(libraryFoldersPath, "utf-8");
        for (const match of libraryFolders.matchAll(/"path"\s+"([^"]+)"/g)) {
          libraries.add(match[1].replace(/\\\\/g, "\\"));
        }
      } catch (error) {
        this.logger.debug(`Unable to read Steam library folders: ${error}`);
      }

      for (const library of libraries) {
        const steamAppsPath = path.join(library, "steamapps");
        let files: string[];
        try {
          files = fs.readdirSync(steamAppsPath);
        } catch {
          continue;
        }
        for (const file of files) {
          const match = /^appmanifest_(\d+)\.acf$/i.exec(file);
          if (!match) {
            continue;
          }
          try {
            const manifest = fs.readFileSync(
              path.join(steamAppsPath, file),
              "utf-8"
            );
            const appId = this.getVdfValue(manifest, "appid") ?? match[1];
            const name = this.getVdfValue(manifest, "name");
            const installDirectory = this.getVdfValue(manifest, "installdir");
            if (
              !name ||
              !installDirectory ||
              this.isSteamRuntime(name)
            ) {
              continue;
            }
            const installPath = path.join(
              steamAppsPath,
              "common",
              installDirectory
            );
            if (!fs.statSync(installPath).isDirectory()) {
              continue;
            }
            installs.push({
              path: installPath,
              appId,
              name,
            });
          } catch (error) {
            this.logger.debug(`Unable to read Steam app manifest ${file}: ${error}`);
          }
        }
      }
    }

    this.steamInstalls = Array.from(
      new Map(installs.map((install) => [install.appId, install])).values()
    );
    this.steamInstallsExpiresAt = Date.now() + 30_000;
    return this.steamInstalls;
  }

  private getSteamGameIconDataUrl(appId: string): string | undefined {
    if (this.steamGameIcons.has(appId)) {
      return this.steamGameIcons.get(appId);
    }

    const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
    const preferredNames = [
      "library_600x900.jpg",
      "library_600x900.png",
      "header.jpg",
      "header.png",
      `${appId}_library_600x900.jpg`,
      `${appId}_library_600x900.png`,
      `${appId}_icon.jpg`,
      `${appId}_icon.png`,
      `${appId}p.jpg`,
      `${appId}p.png`,
      `${appId}_header.jpg`,
      `${appId}_header.png`,
      `${appId}.jpg`,
      `${appId}.png`,
    ];
    for (const steamPath of this.getSteamPaths()) {
      const libraryCachePath = path.join(
        steamPath,
        "appcache",
        "librarycache"
      );
      const gameCachePath = path.join(libraryCachePath, appId);
      let cachedNames: string[] = [];
      try {
        cachedNames = fs
          .readdirSync(gameCachePath, { withFileTypes: true })
          .filter(
            (entry) =>
              entry.isFile() &&
              imageExtensions.has(path.extname(entry.name).toLowerCase()) &&
              !entry.name.toLowerCase().includes("blur")
          )
          .map((entry) => entry.name);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
          this.logger.debug(
            `Unable to read game artwork cache ${gameCachePath}: ${error}`
          );
        }
      }

      const gridPaths: string[] = [];
      try {
        const userDataPath = path.join(steamPath, "userdata");
        for (const user of fs.readdirSync(userDataPath, {
          withFileTypes: true,
        })) {
          if (!user.isDirectory() || !/^\d+$/.test(user.name)) {
            continue;
          }
          const gridPath = path.join(
            userDataPath,
            user.name,
            "config",
            "grid"
          );
          gridPaths.push(
            ...preferredNames.map((name) => path.join(gridPath, name))
          );
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
          this.logger.debug(
            `Unable to read Steam user artwork directories in ${steamPath}: ${error}`
          );
        }
      }

      const candidates = [
        ...preferredNames.map((name) => path.join(gameCachePath, name)),
        ...cachedNames
          .filter((name) => !preferredNames.includes(name))
          .map((name) => path.join(gameCachePath, name)),
        ...preferredNames.map((name) => path.join(libraryCachePath, name)),
        ...gridPaths,
      ];
      for (const iconPath of candidates) {
        try {
          const stats = fs.statSync(iconPath);
          if (!stats.isFile() || stats.size > 512 * 1024) {
            continue;
          }
          const icon = fs.readFileSync(iconPath);
          const extension = path.extname(iconPath).toLowerCase();
          const contentType =
            extension === ".png"
              ? "image/png"
              : extension === ".webp"
                ? "image/webp"
                : "image/jpeg";
          const iconDataUrl = `data:${contentType};base64,${icon.toString("base64")}`;
          this.steamGameIcons.set(appId, iconDataUrl);
          return iconDataUrl;
        } catch {
          continue;
        }
      }
    }
    this.steamGameIcons.set(appId, undefined);
    return undefined;
  }

  private getSteamPaths(): string[] {
    const paths = new Set<string>();
    const home = os.homedir();

    if (process.platform === "win32") {
      for (const environmentPath of [
        process.env["ProgramFiles(x86)"],
        process.env.ProgramFiles,
        process.env.LOCALAPPDATA,
      ]) {
        if (environmentPath) {
          paths.add(path.join(environmentPath, "Steam"));
        }
      }
      try {
        const output = execFileSync(
          "reg.exe",
          ["query", "HKCU\\Software\\Valve\\Steam", "/v", "SteamPath"],
          { encoding: "utf-8", timeout: 2000, stdio: ["ignore", "pipe", "ignore"] }
        );
        const installPath = /SteamPath\s+REG_SZ\s+(.+)/i.exec(output)?.[1]?.trim();
        if (installPath) {
          paths.add(installPath);
        }
      } catch {
        this.logger.debug("Steam install path was not found in the registry");
      }
    } else {
      for (const steamPath of [
        process.env.STEAM_DIR,
        path.join(home, ".steam", "steam"),
        path.join(home, ".steam", "root"),
        path.join(home, ".local", "share", "Steam"),
        path.join(
          home,
          ".var",
          "app",
          "com.valvesoftware.Steam",
          ".local",
          "share",
          "Steam"
        ),
      ]) {
        if (steamPath) {
          paths.add(steamPath);
        }
      }
    }

    return [...paths];
  }

  private getVdfValue(contents: string, key: string): string | undefined {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`"${escapedKey}"\\s+"((?:\\\\.|[^"])*)"`, "i")
      .exec(contents)?.[1]
      ?.replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\");
  }

  private isSteamRuntime(name: string): boolean {
    return /^(steam linux runtime|proton(?:\s|$)|steamworks common redistributables)/i.test(
      name
    );
  }

  private normalizePath(value: string): string {
    let normalized = path.resolve(value.replace(/ \(deleted\)$/, ""));
    try {
      normalized = fs.realpathSync.native(normalized);
    } catch {
      normalized = path.resolve(value.replace(/ \(deleted\)$/, ""));
    }
    return process.platform === "win32" ? normalized.toLowerCase() : normalized;
  }
}
