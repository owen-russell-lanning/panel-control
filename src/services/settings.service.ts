import { app } from "electron";
import * as fs from "fs";
import * as path from "path";
import * as winston from "winston";
import { ApplicationSettings } from "../types/application-settings";

export class SettingsService {
  private readonly filePath: string;
  private settings: ApplicationSettings;

  constructor(
    private readonly logger: winston.Logger,
    filePath?: string
  ) {
    this.filePath =
      filePath ?? path.join(app.getPath("userData"), "settings.json");
    this.settings = this.loadOrCreate();
  }

  public getSettings(): ApplicationSettings {
    return this.settings;
  }

  public saveSettings(settings: ApplicationSettings): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(this.filePath, JSON.stringify(settings, null, 2), "utf-8");
    this.settings = settings;
    this.logger.info(`Settings saved to ${this.filePath}`);
  }

  private loadOrCreate(): ApplicationSettings {
    if (!fs.existsSync(this.filePath)) {
      this.logger.info(`Settings file not found, creating empty settings at ${this.filePath}`);
      const initialSettings: ApplicationSettings = {};
      this.saveSettings(initialSettings);
      return initialSettings;
    }
    else{
      this.logger.info(`Loading settings from ${this.filePath}`)
    }


    try {
      const content = fs.readFileSync(this.filePath, "utf-8");
      const parsedSettings = JSON.parse(content) as ApplicationSettings;
      const {
        gameFpsEnabledAppIds,
        ...settings
      } = parsedSettings;
      const normalizedSettings: ApplicationSettings = {
        ...settings,
        gameMonitoringEnabledAppIds:
          settings.gameMonitoringEnabledAppIds ?? gameFpsEnabledAppIds,
        loadingAppMode: settings.loadingAppMode ?? true,
      };
      this.logger.info(`Settings loaded from ${this.filePath}`);
      return normalizedSettings;
    } catch (error) {
      this.logger.warn(`Failed to parse settings, creating empty settings at ${this.filePath}: ${error}`);
      const fallbackSettings: ApplicationSettings = {};
      this.saveSettings(fallbackSettings);
      return fallbackSettings;
    }
  }
}
