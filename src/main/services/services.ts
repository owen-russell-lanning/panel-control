import * as winston from "winston";
import {
  GAME_PERFORMANCE_POLL_KEY,
  GENERAL_POLL_INTERVAL_SECONDS,
} from "../../shared/constants/poll-intervals";
import { Constructor, SegmentType } from "../../shared/types";
import { clampSystemInfoPollSeconds, createChildLogger } from "../../shared/utils";
import { DesktopBackgroundService } from "./desktop-background.service";
import { DisplayService } from "./display.service";
import { DiscordMicService } from "./discord-mic.service";
import { GameService } from "./game.service";
import { LayoutsService } from "./layouts.service";
import { MusicProvider } from "./music-provider.interface";
import { MusicService } from "./music.service";
import { OsService, createOsService } from "./os.service";
import { PollRegistry } from "./poll-registry.service";
import { SelfMetricsService } from "./self-metrics.service";
import { SettingsService } from "./settings.service";
import { SpotifyService } from "./spotify.service";
import { SystemMetricsService } from "./system-metrics.service";
import { ThemeBackgroundService } from "./theme-background.service";

export class Services {
  public readonly logger: winston.Logger;
  public readonly settings: SettingsService;
  public readonly display: DisplayService;
  public readonly layouts: LayoutsService;
  public readonly desktopBackground: DesktopBackgroundService;
  public readonly themeBackground: ThemeBackgroundService;
  public readonly os: OsService;
  public readonly game: GameService;
  public readonly music: MusicService;
  public readonly spotify: MusicProvider;
  public readonly musicProviders: Map<string, MusicProvider>;
  public readonly discordMic: DiscordMicService;
  public readonly systemMetrics: SystemMetricsService;
  public readonly selfMetrics: SelfMetricsService;
  public readonly pollRegistry: PollRegistry;

  constructor() {
    this.logger = winston.createLogger({
      level: "info",
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.printf(
          ({ level, message, timestamp, service }) =>
            `${timestamp} [${service ?? "App"}] ${level.toUpperCase()}: ${message}`
        )
      ),
      transports: [new winston.transports.Console()],
    });

    this.settings = new SettingsService(
      this.createLogger(SettingsService)
    );

    this.display = new DisplayService(
      this.settings,
      this.createLogger(DisplayService)
    );

    this.layouts = new LayoutsService(this.createLogger(LayoutsService));

    this.desktopBackground = new DesktopBackgroundService(
      this.createLogger(DesktopBackgroundService)
    );

    this.themeBackground = new ThemeBackgroundService(
      this.createLogger(ThemeBackgroundService)
    );

    this.os = createOsService(this.logger);

    this.game = new GameService(
      this.os,
      this.settings,
      this.createLogger(GameService)
    );

    this.music = new MusicService(
      this.os,
      this.createLogger(MusicService)
    );

    this.spotify = new SpotifyService(
      this,
      this.createLogger(SpotifyService)
    );

    this.musicProviders = new Map<string, MusicProvider>();
    this.musicProviders.set(this.spotify.id, this.spotify);

    this.discordMic = new DiscordMicService(
      this.createLogger(DiscordMicService)
    );

    this.systemMetrics = new SystemMetricsService(
      this.os,
      this.createLogger(SystemMetricsService)
    );

    this.selfMetrics = new SelfMetricsService(
      this.os,
      this.createLogger(SelfMetricsService)
    );

    this.pollRegistry = new PollRegistry(this.createLogger(PollRegistry));

    this.pollRegistry.register("system-metrics", {
      alwaysOn: true,
      intervalSeconds: () =>
        clampSystemInfoPollSeconds(
          this.settings.getSettings().systemInfoPollSeconds
        ),
      onTick: () => this.systemMetrics.broadcast(),
    });

    this.pollRegistry.register("libre-hardware", {
      alwaysOn: true,
      intervalSeconds: () =>
        clampSystemInfoPollSeconds(
          this.settings.getSettings().systemInfoPollSeconds
        ),
      onTick: async () => {
        await this.os.updateBackgroundData();
      },
    });

    this.pollRegistry.register(SegmentType.DiskUsage, {
      intervalSeconds: () => this.systemMetrics.getDiskPollIntervalSeconds(),
      onTick: async () => {
        await this.systemMetrics.getDiskUsages();
      },
    });

    this.pollRegistry.register(SegmentType.AppUsage, {
      intervalSeconds: () =>
        clampSystemInfoPollSeconds(
          this.settings.getSettings().systemInfoPollSeconds
        ),
      onTick: () => this.selfMetrics.broadcast(),
    });

    this.pollRegistry.register(SegmentType.Game, {
      intervalSeconds: () => GENERAL_POLL_INTERVAL_SECONDS,
      onTick: () => this.game.broadcast(),
    });

    this.pollRegistry.register(SegmentType.Music, {
      intervalSeconds: () => 1,
      onTick: () => this.music.broadcast(),
    });

    this.pollRegistry.register(GAME_PERFORMANCE_POLL_KEY, {
      intervalSeconds: () =>
        clampSystemInfoPollSeconds(
          this.settings.getSettings().systemInfoPollSeconds
        ),
      onTick: () => this.game.broadcastPerformance(),
      onStop: () => this.game.stop(),
    });
  }

  public async init(): Promise<void> {
    await this.os.ensureDependencies();
    await this.os.identifyDisks();
    this.display.init();
    await this.systemMetrics.getDiskUsages();
    this.pollRegistry.start();
  }

  private createLogger<T>(serviceClass: Constructor<T>): winston.Logger{
    return createChildLogger(this.logger, serviceClass);
  }
  

  
}
