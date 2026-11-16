import * as winston from "winston";
import {
  AudioApplication,
  CpuInfo,
  DiskInfo,
  FullscreenApp,
  GpuInfo,
  MonitoringHelperStatus,
  MusicTrack,
  SteamGame,
  SteamGameInstall,
} from "../types";
import { MemoryInfo, OsService } from "./os.service";
import { ArchOsService } from "./os-services/arch-os-service/arch-os.service";

export class RemoteOsService implements OsService {
  public readonly isRemote: boolean;
  private readonly baseUrl: string;
  private readonly archOsService: ArchOsService;

  constructor(
    baseUrl: string,
    public readonly logger: winston.Logger
  ) {
    const parsedUrl = new URL(baseUrl);
    if (
      !["http:", "https:"].includes(parsedUrl.protocol) ||
      parsedUrl.username ||
      parsedUrl.password ||
      parsedUrl.search ||
      parsedUrl.hash
    ) {
      throw new TypeError(
        "Remote OS host URL must be an HTTP(S) URL without credentials, query, or fragment"
      );
    }
    this.baseUrl = parsedUrl.toString().replace(/\/$/, "");
    this.archOsService = new ArchOsService(this.logger);
    const hostname = parsedUrl.hostname.replace(/^\[|\]$/g, "");
    this.isRemote = !(
      hostname === "localhost" ||
      hostname === "::1" ||
      /^127\./.test(hostname)
    );
  }

  public getCpuInfo(): Promise<CpuInfo> {
    return this.archOsService.getCpuInfo();
  }

  public getHostname(): Promise<string | undefined> {
    return this.archOsService.getHostname();
  }

  public getGpuTemperatureC(): Promise<number | null> {
    return this.request("/v1/gpu/temperature");
  }

  public getGpus(): Promise<GpuInfo[]> {
    return this.request("/v1/gpus");
  }

  public getFullscreenApp(): Promise<FullscreenApp | null> {
    return this.request("/v1/fullscreen-app");
  }

  public getRunningSteamGame(): Promise<FullscreenApp | null> {
    return this.request("/v1/games/running");
  }

  public getSteamGameInstalls(apiKey?: string): Promise<SteamGameInstall[]> {
    const route = apiKey
      ? `/v1/games/installed?api_key=${encodeURIComponent(apiKey)}`
      : "/v1/games/installed";
    return this.request(route);
  }

  public getGamesWithMonitoringInstalled(
    games: SteamGame[]
  ): Promise<SteamGame[]> {
    return this.request("/v1/games/monitoring-installed", "POST", { games });
  }

  public getMonitoringHelperStatus(): Promise<MonitoringHelperStatus> {
    return this.request("/v1/monitoring-helper");
  }

  public async setGameMonitoring(
    game: SteamGame,
    enabled: boolean
  ): Promise<string | undefined> {
    const originalOptions = await this.request<string | null>(
      "/v1/game-monitoring",
      "POST",
      { game, enabled }
    );
    return originalOptions ?? undefined;
  }

  public getMemoryInfo(): Promise<MemoryInfo> {
    return this.request("/v1/memory");
  }

  public getProcessMemoryBytes(): Promise<number> {
    return this.request("/v1/app/memory");
  }

  public getDisks(): Promise<DiskInfo[]> {
    return this.request("/v1/disks");
  }

  public getCurrentMusicTrack(): Promise<MusicTrack | null> {
    return this.request("/v1/music/current");
  }

  public sendMusicCommand(
    command: "playPause" | "next" | "previous",
    player?: string
  ): Promise<void> {
    return this.request("/v1/music/command", "POST", { command, player });
  }

  public getMasterVolume(): Promise<number> {
    return this.request("/v1/volume/master");
  }

  public setMasterVolume(volumePercent: number): Promise<number> {
    return this.request("/v1/volume/master", "PUT", { volumePercent });
  }

  public getAudioApplications(): Promise<AudioApplication[]> {
    return this.request("/v1/audio/applications");
  }

  public setAudioApplicationVolume(
    id: string,
    volumePercent: number
  ): Promise<void> {
    return this.request("/v1/audio/applications/volume", "PUT", {
      id,
      volumePercent,
    });
  }

  private async request<T>(
    route: string,
    method: "GET" | "POST" | "PUT" = "GET",
    body?: unknown
  ): Promise<T> {
    const response = await fetch(`${this.baseUrl}${route}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 512);
      throw new Error(
        `Remote OS host request ${method} ${route} failed with ${response.status}: ${detail}`
      );
    }
    if (response.status === 204) {
      return undefined as T;
    }
    return (await response.json()) as T;
  }
}
