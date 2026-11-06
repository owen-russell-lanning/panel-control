import * as winston from "winston";
import {
  AudioApplication,
  DiskInfo,
  FullscreenApp,
  GpuInfo,
  MonitoringHelperStatus,
  MusicTrack,
  SteamGame,
  SteamGameInstall,
} from "../types";
import { createChildLogger } from "../utils";
import { ArchOsService } from "./arch-os.service";
import { RemoteOsService } from "./remote-os.service";
import { WindowsOsService } from "./windows-os.service";

export type OsResult<T> = T | Promise<T>;

export interface OsService {
  readonly isRemote: boolean;
  getCpuInfo(): OsResult<CpuInfo>;
  getCpuTemperatureC(): OsResult<number | null>;
  getGpuTemperatureC(): OsResult<number | null>;
  getGpus(): OsResult<GpuInfo[]>;
  getFullscreenApp(): OsResult<FullscreenApp | null>;
  getRunningSteamGame(): OsResult<FullscreenApp | null>;
  getSteamGameInstalls(): OsResult<SteamGameInstall[]>;
  getGamesWithMonitoringInstalled(games: SteamGame[]): OsResult<SteamGame[]>;
  getMonitoringHelperStatus(): OsResult<MonitoringHelperStatus>;
  setGameMonitoring(
    game: SteamGame,
    enabled: boolean,
    restoreOptions?: string
  ): OsResult<string | undefined>;
  getMemoryInfo(): OsResult<MemoryInfo>;
  getDisks(): OsResult<DiskInfo[]>;
  getCurrentMusicTrack(): OsResult<MusicTrack | null>;
  sendMusicCommand(
    command: "playPause" | "next" | "previous"
  ): OsResult<void>;
  getMasterVolume(): OsResult<number>;
  setMasterVolume(volumePercent: number): OsResult<number>;
  getAudioApplications(): OsResult<AudioApplication[]>;
  setAudioApplicationVolume(
    id: string,
    volumePercent: number
  ): OsResult<void>;
  getDesktopBackgroundDataUrl(): OsResult<string | null>;
}

export interface CpuInfo {
  usage: number;
  speedMHz: number;
  coreUsage: number[];
}

export interface MemoryInfo {
  usedBytes: number;
  totalBytes: number;
}

export function createOsService(parentLogger: winston.Logger): OsService {
  const configuredRemoteHostUrl =
    process.env.PANEL_CONTROL_REMOTE_OS_URL?.trim();
  if (configuredRemoteHostUrl) {
    return new RemoteOsService(
      configuredRemoteHostUrl,
      createChildLogger(parentLogger, RemoteOsService)
    );
  }

  switch (process.platform) {
    case "linux":
      return new ArchOsService(createChildLogger(parentLogger, ArchOsService));
    case "win32":
      return new WindowsOsService(
        createChildLogger(parentLogger, WindowsOsService)
      );
    default:
      throw new Error(`Unsupported platform: ${process.platform}`);
  }
}
