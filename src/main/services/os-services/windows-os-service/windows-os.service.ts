import type { BrowserWindowConstructorOptions } from "electron";
import type { CpuInfo } from "../../../../shared/types/cpu-info";
import type { MusicCommand, MusicTrack } from "../../../../shared/types/music-track";
import type { FullscreenApp, MonitoringHelperStatus, SteamGame } from "../../../../shared/types/fullscreen-app";
import type { DiskInfo } from "../../../../shared/types/disk-info";
import type { GpuInfo } from "../../../../shared/types/gpu-info";
import type { MemoryInfo } from "../../../../shared/types/memory-info";
import type { SteamGameInstall } from "../../../../shared/types/steam-game-install";
import type { OsUIConstants } from "../../../../shared/types/os-ui-constants";
import * as winston from "winston";
import { WindowsAudio } from "./util/windows-audio";
import { WindowsCpu } from "./util/windows-cpu";
import { WindowsDisks } from "./util/windows-disks";
import { WindowsGame } from "./util/games/windows-game";
import { WindowsGameStats } from "./util/games/windows-game-stats";
import { WindowsGpu } from "./util/windows-gpu";
import { WindowsMemory } from "./util/windows-memory";
import { WindowsMusic } from "./util/windows-music";
import { WindowsThisApp } from "./util/windows-this-app";
import { WindowsMiscGames } from "./util/games/windows-misc-games";
import { LibreHardwareWrapper } from "./util/libre-hardware-wrapper";
import { GamePerformanceMetrics, OsService } from "../../os.service";
import { promisifyExecFile } from "../../../../shared/utils/process.util";
import fs from "node:fs";

export class WindowsOsService implements OsService {
  public readonly logger: winston.Logger;
  private readonly cpu: WindowsCpu;
  private readonly disks: WindowsDisks;
  private readonly gpu: WindowsGpu;
  private readonly game: WindowsGame;
  private readonly gameStats: WindowsGameStats;
  private readonly memory: WindowsMemory;
  private readonly music: WindowsMusic;
  private readonly audio: WindowsAudio;
  private readonly thisApp: WindowsThisApp;
  private readonly libreHardwareWrapper: LibreHardwareWrapper;
  private readonly miscGames: WindowsMiscGames;

  public constructor(logger?: winston.Logger) {
    this.logger = logger ?? winston.createLogger();
    this.libreHardwareWrapper = new LibreHardwareWrapper();
    this.cpu = new WindowsCpu(this.libreHardwareWrapper);
    this.disks = new WindowsDisks();
    this.gpu = new WindowsGpu(this.libreHardwareWrapper);
    this.game = new WindowsGame();
    this.gameStats = new WindowsGameStats(
      this.logger.child({ service: "WindowsGameStats" })
    );
    this.miscGames = new WindowsMiscGames(this.logger);
    this.memory = new WindowsMemory(this.libreHardwareWrapper);
    this.music = new WindowsMusic();
    this.audio = new WindowsAudio();
    this.thisApp = new WindowsThisApp();
  }

  public getBrowserWindowOptions(): Partial<BrowserWindowConstructorOptions> {
    return { transparent: true };
  }

  public getUIConstants(): OsUIConstants {
    return {
      gestures: {
        topEdgeSwipeStartY: 160,
      },
    };
  }

  public async getCpuInfo(): Promise<CpuInfo> {
    var info = await this.cpu.getCpuInfo();
    return info;
  }

  public async getGpus(): Promise<GpuInfo[]> {
    return this.gpu.getGpus();
  }

  public async getHostname(): Promise<string | undefined> {
    try {
      const { stdout } = await promisifyExecFile("hostname", []);
      return stdout.trim() || undefined;
    } catch {
      return undefined;
    }
  }

  public async getMemoryInfo(): Promise<MemoryInfo> {
    return this.memory.getMemoryInfo();
  }

  public async getDisks(): Promise<DiskInfo[]> {
    return this.disks.getDisks();
  }

  public async getProcessMemoryBytes(): Promise<number> {
    return this.thisApp.getProcessMemoryBytes();
  }

  public async getRunningGame(
    excludedGameIds?: string[]
  ): Promise<FullscreenApp | null> {
    return this.game.getRunningGame(excludedGameIds);
  }

  public getGamePerformanceMetrics(
    app: FullscreenApp,
    gameName: string | undefined
  ): GamePerformanceMetrics {
    return this.gameStats.getMetrics(app, gameName);
  }

  public stopGamePerformanceMetrics(): void {
    this.gameStats.stop();
  }

  public async getSteamGameInstalls(): Promise<SteamGameInstall[]> {
    return this.game.getSteamGameInstalls();
  }

  public async getSteamPaths(): Promise<string[]> {
    return this.game.getSteamPaths();
  }

  public getMiscGameNames(): string[] {
    return this.miscGames.getMiscGameNames();
  }

  public async getGamesWithMonitoringInstalled(
    games: SteamGame[]
  ): Promise<SteamGame[]> {
    return this.game.getGamesWithMonitoringInstalled(games);
  }

  public async getMonitoringHelperStatus(): Promise<MonitoringHelperStatus> {
    return this.game.getMonitoringHelperStatus();
  }

  public async setGameMonitoring(
    game: SteamGame,
    enabled: boolean
  ): Promise<string | undefined> {
    return this.game.setGameMonitoring(game, enabled);
  }

  public async setMiscGameMonitoringEnabled(
    gameName: string,
    enabled: boolean
  ): Promise<void> {
    await this.miscGames.setGameMonitoringEnabled(gameName, enabled);
  }

  public async getCurrentMusicTrack(): Promise<MusicTrack | null> {
    return this.music.getCurrentMusicTrack();
  }

  public async sendMusicCommand(
    command: MusicCommand,
    player?: string
  ): Promise<void> {
    return this.music.sendMusicCommand(command, player);
  }

  public async getMasterVolume(): Promise<number> {
    return this.audio.getMasterVolume();
  }

  public async setMasterVolume(volumePercent: number): Promise<number> {
    return this.audio.setMasterVolume(volumePercent);
  }

  public async getAudioApplications(): Promise<
    { id: string; name: string; volume: number }[]
  > {
    var res = await this.audio.getAudioApplications();
    console.log("getAudioApplications", res);
    return res;
  }

  public async setAudioApplicationVolume(
    id: string,
    volumePercent: number
  ): Promise<void> {
    return this.audio.setAudioApplicationVolume(id, volumePercent);
  }

  public async setRunOnStartup(enabled: boolean): Promise<void> {
    this.logger.debug(
      `setRunOnStartup(${enabled}) called but not supported on Windows`
    );
  }

  public async ensureDependencies(): Promise<void> {
    if (!await this.isLibreHardwareMonitorInstalled()) {
      throw new Error("LibreHardwareMonitor is not installed. Please install it before running this application.");
    }
    if (!await this.isPresentMonInstalled()) {
      throw new Error("PresentMon is not installed. Please install it before running this application.");
    }
  }

  public async updateBackgroundData(): Promise<void> {
    await this.libreHardwareWrapper.updateData();
  }

  public async identifyDisks(): Promise<string[]> {
    return this.disks.identifyDisks();
  }

  private async isLibreHardwareMonitorInstalled(): Promise<boolean> {
     try {
    const { stdout } = await promisifyExecFile("tasklist", [
      "/FI",
      "IMAGENAME eq LibreHardwareMonitor.exe",
      "/NH",
    ]);

    return stdout.toLowerCase().includes("librehardwaremonitor.exe");
  } catch {
    return false;
  }
  }

  private async isPresentMonInstalled(): Promise<boolean> {
    try {
      const { stdout } = await promisifyExecFile("where", ["PresentMon.exe"]);
      return stdout.trim().length > 0;
    } catch {
      return false;
    }
  }
}