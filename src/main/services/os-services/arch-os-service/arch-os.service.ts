import type { BrowserWindowConstructorOptions } from "electron";
import type { CpuInfo } from "../../../../shared/types/cpu-info";
import type { MusicCommand, MusicTrack } from "../../../../shared/types/music-track";
import type { FullscreenApp, MonitoringHelperStatus, SteamGame } from "../../../../shared/types/fullscreen-app";
import type { DiskInfo } from "../../../../shared/types/disk-info";
import type { GpuInfo } from "../../../../shared/types/gpu-info";
import type { MemoryInfo } from "../../../../shared/types/memory-info";
import type { SteamGameInstall } from "../../../../shared/types/steam-game-install";
import type { OsUIConstants } from "../../../../shared/types/os-ui-constants";
import * as cp from "node:child_process";
import * as fs from "node:fs/promises";
import * as winston from "winston";
import { ArchAudio } from "./util/arch-audio";
import { ArchCpu } from "./util/arch-cpu";
import { ArchDisks } from "./util/arch-disks";
import { ArchGame } from "./util/games/arch-game";
import { ArchGameStats } from "./util/games/arch-game-stats";
import { ArchGpu } from "./util/arch-gpu";
import { ArchMemory } from "./util/arch-memory";
import { ArchMusic } from "./util/arch-music";
import { ArchThisApp } from "./util/arch-this-app";
import { GamePerformanceMetrics, OsService } from "../../os.service";

export class ArchOsService  implements OsService   {
  public readonly logger: winston.Logger;
  private readonly cpu: ArchCpu;
  private readonly disks: ArchDisks;
  private readonly gpu: ArchGpu;
  private readonly game: ArchGame;
  private readonly gameStats: ArchGameStats;
  private readonly memory: ArchMemory;
  private readonly music: ArchMusic;
  private readonly audio: ArchAudio;
  private readonly thisApp: ArchThisApp;

  public constructor(logger?: winston.Logger) {
    this.logger = logger ?? winston.createLogger();
    this.cpu = new ArchCpu();
    this.disks = new ArchDisks();
    this.gpu = new ArchGpu();
    this.game = new ArchGame(this.logger);
    this.gameStats = new ArchGameStats(
      this.logger.child({ service: "ArchGameStats" })
    );
    this.memory = new ArchMemory();
    this.music = new ArchMusic();
    this.audio = new ArchAudio();
    this.thisApp = new ArchThisApp();
  }

  public getBrowserWindowOptions(): Partial<BrowserWindowConstructorOptions> {
    return {};
  }

  public getUIConstants(): OsUIConstants {
    return {
      gestures: {
        topEdgeSwipeStartY: 32,
      },
    };
  }

  public async getCpuInfo(): Promise<CpuInfo> {
    return this.cpu.getCpuInfo();
  }

  public async getGpus(): Promise<GpuInfo[]> {
    return this.gpu.getGpus();
  }

  public async getHostname(): Promise<string | undefined> {
    try {
      return (
        (await fs.readFile("/proc/sys/kernel/hostname", "utf8")).trim() ||
        undefined
      );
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
    return this.game.getMiscGameNames();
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
    await this.game.setMiscGameMonitoringEnabled(gameName, enabled);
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
    return this.audio.getAudioApplications();
  }

  public async setAudioApplicationVolume(
    id: string,
    volumePercent: number
  ): Promise<void> {
    return this.audio.setAudioApplicationVolume(id, volumePercent);
  }

  public async setRunOnStartup(enabled: boolean): Promise<void> {
    const action = enabled ? "enable" : "disable";
    try {
      cp.execSync(`systemctl --user ${action} panel-control.service`, {
        stdio: "pipe",
      });
      this.logger.info(
        `${action}d panel-control.service for run on startup`
      );
    } catch (error) {
      this.logger.warn(
        `Failed to ${action} panel-control.service: ${error}`
      );
      throw error;
    }
  }

  public async ensureDependencies(): Promise<void> {
  }

  public async updateBackgroundData(): Promise<void> {
  }

  public async identifyDisks(): Promise<string[]> {
    return [];
  }
}
