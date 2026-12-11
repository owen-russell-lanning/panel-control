import * as path from "path";
import * as winston from "winston";
import { BrowserWindow } from "electron";
import {
  CurrentGame,
  InstalledSteamGame,
  MiscGame,
  SteamGame,
  SteamGameInstall,
} from "../../shared/types";
import {
  GameFpsService,
  GamePerformanceMetrics,
} from "./game-fps.service";
import { OsService } from "./os.service";
import { SettingsService } from "./settings.service";
import { GameArtworkService } from "./game-artwork.service";
import { createDefaultProviders } from "./artwork-providers";

export class GameService {
  private readonly artworkService: GameArtworkService;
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
    this.artworkService = new GameArtworkService(
      logger.child({ service: "GameArtworkService" }),
      createDefaultProviders(
        Promise.resolve(this.osService.getSteamPaths())
      ),
      () => this.settingsService.getSettings().rawgApiKey
    );
  }

  public getCurrentGame(): Promise<CurrentGame | null> {
    return this.detectCurrentGame(false);
  }

  public getArtworkService(): GameArtworkService {
    return this.artworkService;
  }

  public async getGameBackgroundArtwork(
    appId: string
  ): Promise<string | undefined> {
    if (/^\d+$/.test(appId)) {
      if (this.isGameExcluded(this.getSteamGameExclusionKey(appId))) {
        return undefined;
      }
      const installs = await this.getOperatingSystemSteamInstalls();
      const install = installs.find((i) => i.appId === appId);
      if (!install) {
        return undefined;
      }
      const artwork = await this.artworkService.getGameArtwork(install.name, appId);
      return artwork.hero;
    }

    if (appId.startsWith("non-steam:")) {
      if (this.isGameExcluded(appId)) {
        return undefined;
      }
      const gameName = appId.slice("non-steam:".length);
      const artwork = await this.artworkService.getGameArtwork(gameName);
      return artwork.hero;
    }

    return undefined;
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
    const excludedGameIds = new Set(settings.excludedGameIds ?? []);
    const games = (await this.getOperatingSystemSteamInstalls()).map(
      ({
        appId,
        name,
        steamUserId,
        steamUserName,
        steamUserAvatar,
      }) => ({
        appId,
        name,
        steamUserId,
        steamUserName,
        steamUserAvatar,
      })
    );
    const monitoredGames = new Set(
      (await this.osService.getGamesWithMonitoringInstalled(games)).map(
        (game) => this.getGameMonitoringKey(game)
      )
    );
    const gamesWithArtwork = await Promise.all(
      games.map(async (game) => {
        const key = this.getGameMonitoringKey(game);
        const monitoringConfigured = monitoredGames.has(key);
        const artwork = await this.artworkService.getGameArtwork(game.name, game.appId);
        return {
          ...game,
          iconDataUrl: artwork.icon,
          monitoringEnabled:
            enabledAppIds.has(key) ||
            (monitoringConfigured && enabledAppIds.has(game.appId)),
          monitoringConfigured,
          excluded: excludedGameIds.has(
            this.getSteamGameExclusionKey(game.appId)
          ),
        };
      })
    );
    return gamesWithArtwork.sort((left, right) =>
      left.name.localeCompare(right.name)
    );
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
    if (
      enabled &&
      this.isGameExcluded(this.getSteamGameExclusionKey(game.appId))
    ) {
      throw new Error(`Steam game ${game.appId} is excluded`);
    }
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

  public async setSteamGameExcluded(
    game: SteamGame,
    excluded: boolean
  ): Promise<InstalledSteamGame[]> {
    const installs = await this.getOperatingSystemSteamInstalls();
    const install = installs.find(
      (candidate) =>
        candidate.appId === game.appId &&
        candidate.steamUserId === game.steamUserId
    );
    if (!install) {
      throw new Error(`Steam game ${game.appId} is not installed`);
    }

    if (excluded) {
      const installedGames = await this.listInstalledSteamGames();
      for (const installedGame of installedGames) {
        if (
          installedGame.appId === game.appId &&
          installedGame.monitoringEnabled
        ) {
          await this.setGameMonitoringEnabled(installedGame, false);
        }
      }
    }

    const settings = this.settingsService.getSettings();
    const excludedGameIds = new Set(settings.excludedGameIds ?? []);
    const exclusionKey = this.getSteamGameExclusionKey(game.appId);
    if (excluded) {
      excludedGameIds.add(exclusionKey);
    } else {
      excludedGameIds.delete(exclusionKey);
    }
    this.settingsService.saveSettings({
      ...this.settingsService.getSettings(),
      excludedGameIds: Array.from(excludedGameIds),
    });

    await this.broadcastCurrentGame(false);
    return this.listInstalledSteamGames();
  }

  public async listMiscGames(): Promise<MiscGame[]> {
    const names = await Promise.resolve(this.osService.getMiscGameNames());
    const settings = this.settingsService.getSettings();
    const enabledIds = new Set(settings.gameMonitoringEnabledAppIds ?? []);
    return names.map((name) => ({
      id: `non-steam:${name}`,
      name,
      monitoringEnabled: enabledIds.has(`non-steam:${name}`),
    }));
  }

  public async setMiscGameMonitoringEnabled(id: string, enabled: boolean): Promise<MiscGame[]> {
    const settings = this.settingsService.getSettings();
    const enabledIds = new Set(settings.gameMonitoringEnabledAppIds ?? []);
    if (enabled) {
      enabledIds.add(id);
    } else {
      enabledIds.delete(id);
    }
    this.settingsService.saveSettings({
      ...settings,
      gameMonitoringEnabledAppIds: Array.from(enabledIds),
    });
    return this.listMiscGames();
  }

  private getGameMonitoringKey(game: SteamGame): string {
    return game.steamUserId
      ? `${game.steamUserId}:${game.appId}`
      : game.appId;
  }

  private async detectCurrentGame(
    includeFps: boolean
  ): Promise<CurrentGame | null> {
    const excludedGameIds =
      this.settingsService.getSettings().excludedGameIds ?? [];
    const runningGame = await this.osService.getRunningGame(excludedGameIds);
    if (runningGame?.steamAppId) {
      const steamGame = await this.findSteamGame(
        runningGame.executablePath,
        runningGame.steamAppId
      );
      if (steamGame) {
        if (this.isGameExcluded(this.getSteamGameExclusionKey(steamGame.appId))) {
          this.fpsService.stop();
          return null;
        }
        return await this.createCurrentGame(runningGame, steamGame, includeFps);
      }
    }
    else if (runningGame && !this.isNonSteamGameExcluded(runningGame)) {
      return await this.createCurrentGame(runningGame, null, includeFps);
    }

    this.fpsService.stop();
    return null;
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

  private async createCurrentGame(
    app: CurrentGame["app"],
    steamGame: SteamGame | null,
    includeFps = false
  ): Promise<CurrentGame> {
    let fpsEnabled = false;
    let gameName = app.nickname ?? app.processName;

    if (steamGame) {
      fpsEnabled = (
        this.settingsService.getSettings().gameMonitoringEnabledAppIds ?? []
      ).some(
        (key) =>
          key === steamGame.appId || key.endsWith(`:${steamGame.appId}`)
      );
      gameName = steamGame.name;
    } else {
      const enabledIds = new Set(
        this.settingsService.getSettings().gameMonitoringEnabledAppIds ?? []
      );
      fpsEnabled =
        enabledIds.has(`non-steam:${gameName}`) ||
        (app.nickname ? enabledIds.has(`non-steam:${app.nickname}`) : false) ||
        enabledIds.has(`non-steam:${app.processName}`);
    }

    if (!fpsEnabled) {
      this.fpsService.stop();
    }
    const metrics =
      includeFps && fpsEnabled
        ? this.fpsService.getMetrics(app, gameName)
        : { fps: null, frameTimeSamples: [] };

    const artwork = await this.artworkService.getGameArtwork(
      gameName,
      steamGame?.appId
    );

    const result = {
      app,
      steamGame: steamGame
        ? {
            ...steamGame,
            iconDataUrl: artwork.icon,
          }
        : {
            ...{ appId: "", name: gameName },
            iconDataUrl: artwork.icon,
          },
      ...metrics,
    };
    return result;
  }

  private getOperatingSystemSteamInstalls(): Promise<SteamGameInstall[]> {
    const settings = this.settingsService.getSettings();
    return Promise.resolve(
      this.osService.getSteamGameInstalls(settings.steamApiKey)
    );
  }

  private getSteamGameExclusionKey(appId: string): string {
    return `steam:${appId}`;
  }

  private isGameExcluded(exclusionKey: string): boolean {
    const excludedGameIds = new Set(
      this.settingsService.getSettings().excludedGameIds ?? []
    );
    return excludedGameIds.has(exclusionKey);
  }

  private isNonSteamGameExcluded(game: CurrentGame["app"]): boolean {
    const names = [game.nickname, game.processName, game.windowTitle].filter(
      (name): name is string => Boolean(name)
    );
    const excludedGameIds = new Set(
      this.settingsService.getSettings().excludedGameIds ?? []
    );
    return names.some((name) => excludedGameIds.has(`non-steam:${name}`));
  }

}
