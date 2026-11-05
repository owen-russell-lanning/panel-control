import * as winston from "winston";
import {
  AudioApplication,
  DiskInfo,
  FullscreenApp,
  GpuInfo,
  MonitoringHelperStatus,
  MusicTrack,
  SteamGame,
} from "../types";
import { createChildLogger } from "../utils";
import { ArchOsService } from "./arch-os.service";
import { WindowsOsService } from "./windows-os.service";

export interface OsService {
  getCpuInfo(): CpuInfo;
  getCpuTemperatureC(): number | null;
  getGpuTemperatureC(): number | null;
  getGpus(): GpuInfo[];
  getFullscreenApp(): FullscreenApp | null;
  getGamesWithMonitoringInstalled(games: SteamGame[]): SteamGame[];
  getMonitoringHelperStatus(): MonitoringHelperStatus;
  setGameMonitoring(
    game: SteamGame,
    enabled: boolean,
    restoreOptions?: string
  ): string | undefined;
  getMemoryInfo(): MemoryInfo;
  getDisks(): DiskInfo[];
  getCurrentMusicTrack(): MusicTrack | null;
  sendMusicCommand(command: "playPause" | "next" | "previous"): void;
  getMasterVolume(): number;
  setMasterVolume(volumePercent: number): number;
  getAudioApplications(): AudioApplication[];
  setAudioApplicationVolume(id: string, volumePercent: number): void;
  getDesktopBackgroundPath(): string | null;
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
