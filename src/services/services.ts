import * as winston from "winston";
import { Constructor } from "../types";
import { createChildLogger } from "../utils";
import { DisplayService } from "./display.service";
import { LayoutsService } from "./layouts.service";
import { OsService, createOsService } from "./os.service";
import { SettingsService } from "./settings.service";

export class Services {
  public readonly logger: winston.Logger;
  public readonly settings: SettingsService;
  public readonly display: DisplayService;
  public readonly layouts: LayoutsService;
  public readonly os: OsService;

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
  }

  public async init(): Promise<void> {
    this.display.init();
  }

  private createLogger<T>(serviceClass: Constructor<T>): winston.Logger{
    return createChildLogger(this.logger, serviceClass);
  }
  

  
}
