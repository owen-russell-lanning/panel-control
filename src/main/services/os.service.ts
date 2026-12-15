import type { BrowserWindowConstructorOptions } from "electron";
import * as winston from "winston";
import {
  AudioApplication,
  CpuInfo,
  DiskInfo,
  FullscreenApp,
  GpuInfo,
  MemoryInfo,
  MonitoringHelperStatus,
  MusicCommand,
  MusicTrack,
  OsUIConstants,
  SteamGame,
  SteamGameInstall,
} from "../../shared/types";
import { createChildLogger } from "../../shared/utils";
import { ArchOsService } from "./os-services/arch-os-service/arch-os.service";
import { WindowsOsService } from "./os-services/windows-os-service/windows-os.service";

export type OsResult<T> = T | Promise<T>;

export interface GamePerformanceMetrics {
  fps: number | null;
  frameTimeSamples: number[];
}

export interface OsService {
  getUIConstants(): OsUIConstants;
  getBrowserWindowOptions(): Partial<BrowserWindowConstructorOptions>;
  getCpuInfo(): OsResult<CpuInfo>;
  getHostname(): OsResult<string | undefined>;
  getGpus(): OsResult<GpuInfo[]>;
  getRunningGame(excludedGameIds?: string[]): OsResult<FullscreenApp | null>;
  getGamePerformanceMetrics(
    app: FullscreenApp,
    gameName: string | undefined
  ): OsResult<GamePerformanceMetrics>;
  stopGamePerformanceMetrics(): void;
  getSteamGameInstalls(apiKey?: string): OsResult<SteamGameInstall[]>;
  getSteamPaths(): OsResult<string[]>;
  getMiscGameNames(): string[];
  setMiscGameMonitoringEnabled(
    gameName: string,
    enabled: boolean
  ): OsResult<void>;
  getGamesWithMonitoringInstalled(games: SteamGame[]): OsResult<SteamGame[]>;
  getMonitoringHelperStatus(): OsResult<MonitoringHelperStatus>;
  setGameMonitoring(
    game: SteamGame,
    enabled: boolean,
    restoreOptions?: string
  ): OsResult<string | undefined>;
  getMemoryInfo(): OsResult<MemoryInfo>;
  getProcessMemoryBytes(): OsResult<number>;
  getDisks(): OsResult<DiskInfo[]>;
  getCurrentMusicTrack(): OsResult<MusicTrack | null>;
  sendMusicCommand(
    command: MusicCommand,
    player?: string
  ): OsResult<void>;
  getMasterVolume(): OsResult<number>;
  setMasterVolume(volumePercent: number): OsResult<number>;
  getAudioApplications(): OsResult<AudioApplication[]>;
  setAudioApplicationVolume(
    id: string,
    volumePercent: number
  ): OsResult<void>;
  setRunOnStartup(enabled: boolean): OsResult<void>;
  ensureDependencies(): Promise<void>;
  updateBackgroundData(): Promise<void>;
  identifyDisks(): Promise<string[]>;
}

export function createOsService(parentLogger: winston.Logger): OsService {
  if (process.platform === "win32") {
    return new WindowsOsService(createChildLogger(parentLogger, WindowsOsService));
  }
  return new ArchOsService(createChildLogger(parentLogger, ArchOsService));
}
