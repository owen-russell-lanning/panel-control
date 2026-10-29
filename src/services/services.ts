import * as winston from "winston";
import { Constructor } from "../types";
import { createChildLogger } from "../utils";
import { DisplayService } from "./display.service";
import { LayoutsService } from "./layouts.service";
import { OsService, createOsService } from "./os.service";
import { PollWorker } from "./poll-worker.service";
import { SettingsService } from "./settings.service";
import { SystemMetricsService } from "./system-metrics.service";

export class Services {
  public readonly logger: winston.Logger;
  public readonly settings: SettingsService;
  public readonly display: DisplayService;
  public readonly layouts: LayoutsService;
  public readonly os: OsService;
  public readonly systemMetrics: SystemMetricsService;
  public readonly pollWorker: PollWorker;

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

    this.os = createOsService(this.logger);

    this.systemMetrics = new SystemMetricsService(
      this.os,
      this.createLogger(SystemMetricsService)
    );

    this.pollWorker = new PollWorker(
      this.settings,
      this.createLogger(PollWorker),
      () => this.systemMetrics.broadcast()
    );
  }

  public async init(): Promise<void> {
    this.display.init();
    this.pollWorker.start();
  }

  private createLogger<T>(serviceClass: Constructor<T>): winston.Logger{
    return createChildLogger(this.logger, serviceClass);
  }
  

  
}
