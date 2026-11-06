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
import { RemoteOsService } from "./remote-os.service";

export const DEFAULT_OS_HOST_URL = "http://127.0.0.1:41837";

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
  getProcessMemoryBytes(): OsResult<number>;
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
  return new RemoteOsService(
    configuredRemoteHostUrl || DEFAULT_OS_HOST_URL,
    createChildLogger(parentLogger, RemoteOsService)
  );
}
