import { execFileSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as winston from "winston";
import { BrowserWindow } from "electron";
import {
  CurrentGame,
  InstalledSteamGame,
  SteamGame,
  SteamGameInstall,
} from "../types";
import {
  GameFpsService,
  GamePerformanceMetrics,
} from "./game-fps.service";
import { OsService } from "./os.service";
import { SettingsService } from "./settings.service";

export class GameService {
  private steamInstalls: SteamGameInstall[] | undefined;
  private steamInstallsExpiresAt = 0;
  private readonly steamGameIcons = new Map<string, string | undefined>();
  private readonly steamGameBackgrounds = new Map<string, string | undefined>();
  private readonly steamGameBackgroundRequests = new Map<
    string,
    Promise<string | undefined>
  >();
  private readonly fpsService: GameFpsService;
  private lastBroadcastPerformance:
    | { gameKey: string; metrics: GamePerformanceMetrics }
    | undefined;

  constructor(
    private readonly osService: OsService,
    private readonly settingsService: SettingsService,
    public readonly logger: winston.Logger
  ) {
    this.fpsService = new GameFpsService(
      logger.child({ service: "GameFpsService" })
    );
  }

  public getCurrentGame(): Promise<CurrentGame | null> {
    return this.detectCurrentGame(false);
  }

  public async getGameBackgroundArtwork(
    appId: string
  ): Promise<string | undefined> {
    if (
      !(await this.getOperatingSystemSteamInstalls()).some(
        (install) => install.appId === appId
      )
    ) {
      return undefined;
    }
    const localArtwork = this.getSteamGameBackgroundDataUrl(appId);
    if (localArtwork) {
      return localArtwork;
    }
    const pendingRequest = this.steamGameBackgroundRequests.get(appId);
    if (pendingRequest) {
      return pendingRequest;
    }
    const request = this.fetchSteamGameBackgroundArtwork(appId).then(
      (artwork) => {
        this.steamGameBackgrounds.set(appId, artwork);
        this.steamGameBackgroundRequests.delete(appId);
        return artwork;
      },
      (error: unknown) => {
        this.steamGameBackgroundRequests.delete(appId);
        this.logger.debug(
          `Unable to fetch Steam background artwork for ${appId}: ${error}`
        );
        return undefined;
      }
    );
    this.steamGameBackgroundRequests.set(appId, request);
    return request;
  }

  public broadcast(): Promise<void> {
    return this.broadcastCurrentGame(false);
  }

  public broadcastPerformance(): Promise<void> {
    return this.broadcastCurrentGame(true);
  }

  private async broadcastCurrentGame(
    includePerformance: boolean
  ): Promise<void> {
    let currentGame = await this.detectCurrentGame(includePerformance);
    if (includePerformance) {
      this.lastBroadcastPerformance = currentGame
        ? {
            gameKey: this.getPerformanceGameKey(currentGame),
            metrics: {
              fps: currentGame.fps,
              frameTimeSamples: [...currentGame.frameTimeSamples],
            },
          }
        : undefined;
    } else if (currentGame) {
      const gameKey = this.getPerformanceGameKey(currentGame);
      if (this.lastBroadcastPerformance?.gameKey === gameKey) {
        currentGame = {
          ...currentGame,
          ...this.lastBroadcastPerformance.metrics,
        };
      } else {
        this.lastBroadcastPerformance = undefined;
      }
    } else {
      this.lastBroadcastPerformance = undefined;
    }

    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send("game:current", currentGame);
      }
    }
  }

  public stop(): void {
    this.fpsService.stop();
    this.lastBroadcastPerformance = undefined;
  }

  private getPerformanceGameKey(currentGame: CurrentGame): string {
    return (
      currentGame.app.steamAppId ??
      currentGame.steamGame?.name ??
      currentGame.app.processName
    );
  }

  public async listInstalledSteamGames(): Promise<InstalledSteamGame[]> {
    const settings = this.settingsService.getSettings();
    const enabledAppIds = new Set(
      settings.gameMonitoringEnabledAppIds ?? []
    );
    const games = (await this.getOperatingSystemSteamInstalls()).map(
      ({ appId, name, steamUserId }) => ({
        appId,
        name,
        steamUserId,
      })
    );
    const monitoredGames = new Set(
      (await this.osService.getGamesWithMonitoringInstalled(games)).map(
        (game) => this.getGameMonitoringKey(game)
      )
    );
    return games
      .map((game) => {
        const key = this.getGameMonitoringKey(game);
        const monitoringConfigured = monitoredGames.has(key);
        return {
          ...game,
          iconDataUrl: this.getSteamGameIconDataUrl(game.appId),
          monitoringEnabled:
            enabledAppIds.has(key) ||
            (monitoringConfigured && enabledAppIds.has(game.appId)),
          monitoringConfigured,
        };
      })
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  public async setGameMonitoringEnabled(
    game: SteamGame,
    enabled: boolean
  ): Promise<InstalledSteamGame[]> {
    const install = (await this.getOperatingSystemSteamInstalls()).find(
      (candidate) =>
        candidate.appId === game.appId &&
        candidate.steamUserId === game.steamUserId
    );
    if (!install) {
      throw new Error(`Steam game ${game.appId} is not installed`);
    }

    const settings = this.settingsService.getSettings();
    const enabledAppIds = new Set(
      settings.gameMonitoringEnabledAppIds ?? []
    );
    const wasLegacyEnabled = enabledAppIds.has(game.appId);
    const installedGames = wasLegacyEnabled
      ? await this.listInstalledSteamGames()
      : [];
    const launchOptionsBackups = { ...settings.gameLaunchOptionsBackups };
    const key = this.getGameMonitoringKey(game);
    const restoreOptions = launchOptionsBackups[key];
    const originalOptions = await this.osService.setGameMonitoring(
      game,
      enabled,
      restoreOptions
    );
    if (enabled && originalOptions !== undefined) {
      launchOptionsBackups[key] = originalOptions;
    } else if (!enabled) {
      delete launchOptionsBackups[key];
    }

    enabledAppIds.delete(game.appId);
    if (wasLegacyEnabled) {
      installedGames
        .filter(
          (installedGame) =>
            installedGame.appId === game.appId &&
            installedGame.monitoringConfigured
        )
        .forEach((installedGame) =>
          enabledAppIds.add(this.getGameMonitoringKey(installedGame))
        );
    }
    if (enabled) {
      enabledAppIds.add(key);
    } else {
      enabledAppIds.delete(key);
    }
    this.settingsService.saveSettings({
      ...settings,
      gameMonitoringEnabledAppIds: Array.from(enabledAppIds),
      gameLaunchOptionsBackups: launchOptionsBackups,
    });
    return this.listInstalledSteamGames();
  }

  private getGameMonitoringKey(game: SteamGame): string {
    return game.steamUserId
      ? `${game.steamUserId}:${game.appId}`
      : game.appId;
  }

  private async detectCurrentGame(
    includeFps: boolean
  ): Promise<CurrentGame | null> {
    const app = await this.osService.getFullscreenApp();
    if (app) {
      const steamGame = await this.findSteamGame(
        app.executablePath,
        app.steamAppId
      );
      if (steamGame) {
        return this.createCurrentGame(app, steamGame, includeFps);
      }
    }

    const runningSteamApp = await this.osService.getRunningSteamGame();
    if (runningSteamApp?.steamAppId) {
      const steamGame = await this.findSteamGame(
        runningSteamApp.executablePath,
        runningSteamApp.steamAppId
      );
      if (steamGame) {
        return this.createCurrentGame(runningSteamApp, steamGame, includeFps);
      }
    }

    this.fpsService.stop();
    return (
      (app
        ? { app, steamGame: null, fps: null, frameTimeSamples: [] }
        : null)
    );
  }

  private async findSteamGame(
    executablePath: string,
    steamAppId?: string
  ): Promise<SteamGame | null> {
    const installs = await this.getOperatingSystemSteamInstalls();
    const installById = steamAppId
      ? installs.find((candidate) => candidate.appId === steamAppId)
      : undefined;
    if (installById) {
      return { appId: installById.appId, name: installById.name };
    }
    const install = installs.find(({ path: installPath }) => {
      const pathApi = /^[a-z]:[\\/]/i.test(installPath)
        ? path.win32
        : path.posix;
      const normalizeRemotePath = (value: string): string => {
        const normalized = pathApi.resolve(value.replace(/ \(deleted\)$/, ""));
        return pathApi === path.win32 ? normalized.toLowerCase() : normalized;
      };
      return normalizeRemotePath(executablePath).startsWith(
        `${normalizeRemotePath(installPath)}${pathApi.sep}`
      );
    });
    if (install) {
      return { appId: install.appId, name: install.name };
    }
    return null;
  }

  private createCurrentGame(
    app: CurrentGame["app"],
    steamGame: SteamGame,
    includeFps = false
  ): CurrentGame {
    const fpsEnabled = (
      this.settingsService.getSettings().gameMonitoringEnabledAppIds ?? []
    ).some(
      (key) =>
        key === steamGame.appId || key.endsWith(`:${steamGame.appId}`)
    );
    if (!fpsEnabled) {
      this.fpsService.stop();
    }
    const metrics =
      includeFps && fpsEnabled
        ? this.osService.isRemote
          ? { fps: null, frameTimeSamples: [] }
          : this.fpsService.getMetrics(app, steamGame.name)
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

  private getOperatingSystemSteamInstalls(): Promise<SteamGameInstall[]> {
    if (this.steamInstalls && Date.now() < this.steamInstallsExpiresAt) {
      return Promise.resolve(this.steamInstalls);
    }
    return Promise.resolve(this.osService.getSteamGameInstalls()).then(
      (installs) => {
        this.steamInstalls = installs;
        this.steamInstallsExpiresAt = Date.now() + 30_000;
        return installs;
      }
    );
  }

  private getSteamGameIconDataUrl(appId: string): string | undefined {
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
    return this.getSteamGameArtworkDataUrl(
      appId,
      this.steamGameIcons,
      preferredNames,
      512 * 1024
    );
  }

  private getSteamGameBackgroundDataUrl(appId: string): string | undefined {
    const preferredNames = [
      "library_hero.jpg",
      "library_hero.png",
      "library_hero.webp",
      `${appId}_library_hero.jpg`,
      `${appId}_library_hero.png`,
      "hero.jpg",
      "hero.png",
      "library_header.jpg",
      "library_header.png",
      "header.jpg",
      "header.png",
      `${appId}_header.jpg`,
      `${appId}_header.png`,
    ];
    return this.getSteamGameArtworkDataUrl(
      appId,
      this.steamGameBackgrounds,
      preferredNames,
      8 * 1024 * 1024,
      true
    );
  }

  private async fetchSteamGameBackgroundArtwork(
    appId: string
  ): Promise<string | undefined> {
    const urls = [
      `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_hero.jpg`,
      `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_header.jpg`,
      `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/library_hero.jpg`,
      `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`,
    ];
    for (const url of urls) {
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) {
          continue;
        }
        const contentType = response.headers.get("content-type")?.split(";")[0];
        if (!contentType || !["image/jpeg", "image/png", "image/webp"].includes(contentType)) {
          continue;
        }
        const image = Buffer.from(await response.arrayBuffer());
        if (image.length === 0 || image.length > 8 * 1024 * 1024) {
          continue;
        }
        return `data:${contentType};base64,${image.toString("base64")}`;
      } catch (error) {
        this.logger.debug(
          `Unable to fetch Steam background artwork from ${url}: ${error}`
        );
      }
    }
    return undefined;
  }

  private getSteamGameArtworkDataUrl(
    appId: string,
    cache: Map<string, string | undefined>,
    preferredNames: string[],
    maxFileSize: number,
    includeOtherArtwork = false
  ): string | undefined {
    if (cache.has(appId)) {
      return cache.get(appId);
    }

    const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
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
          .filter(
            (name) =>
              !preferredNames.includes(name) &&
              (!includeOtherArtwork || /hero|header/i.test(name))
          )
          .map((name) => path.join(gameCachePath, name)),
        ...preferredNames.map((name) => path.join(libraryCachePath, name)),
        ...gridPaths,
      ];
      for (const iconPath of candidates) {
        try {
          const stats = fs.statSync(iconPath);
          if (!stats.isFile() || stats.size > maxFileSize) {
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
          cache.set(appId, iconDataUrl);
          return iconDataUrl;
        } catch {
          continue;
        }
      }
    }
    cache.set(appId, undefined);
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

}
