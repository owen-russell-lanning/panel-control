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
  SteamGame,
  SteamGameInstall,
} from "../../shared/types";
import { createChildLogger } from "../../shared/utils";
import { ArchOsService } from "./os-services/arch-os-service/arch-os.service";

export type OsResult<T> = T | Promise<T>;

export interface OsService {
  readonly isRemote: boolean;
  getCpuInfo(): OsResult<CpuInfo>;
  getHostname(): OsResult<string | undefined>;
  getGpus(): OsResult<GpuInfo[]>;
  getRunningGame(): OsResult<FullscreenApp | null>;
  getSteamGameInstalls(apiKey?: string): OsResult<SteamGameInstall[]>;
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
}

export function createOsService(parentLogger: winston.Logger): OsService {
  return new ArchOsService(createChildLogger(parentLogger, ArchOsService));
}
