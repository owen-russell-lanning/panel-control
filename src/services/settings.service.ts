import { app } from "electron";
import * as fs from "fs";
import * as path from "path";
import { ApplicationSettings } from "../types/application-settings";

export class SettingsService {
  private readonly filePath: string;
  private settings: ApplicationSettings;

  constructor(filePath?: string) {
    this.filePath =
      filePath ?? path.join(app.getPath("userData"), "settings.json");
    this.settings = this.loadOrCreate();
  }

  getSettings(): ApplicationSettings {
    return this.settings;
  }

  saveSettings(settings: ApplicationSettings): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(this.filePath, JSON.stringify(settings, null, 2), "utf-8");
    this.settings = settings;
  }

  private loadOrCreate(): ApplicationSettings {
    if (!fs.existsSync(this.filePath)) {
      const initialSettings: ApplicationSettings = {};
      this.saveSettings(initialSettings);
      return initialSettings;
    }

    try {
      const content = fs.readFileSync(this.filePath, "utf-8");
      return JSON.parse(content) as ApplicationSettings;
    } catch {
      const fallbackSettings: ApplicationSettings = {};
      this.saveSettings(fallbackSettings);
      return fallbackSettings;
    }
  }
}
