import { SettingsService } from "./settings.service";
import { WindowService } from "./window.service";

export class Services {
  readonly settings: SettingsService;
  readonly window: WindowService;

  constructor() {
    this.settings = new SettingsService();
    this.window = new WindowService(this.settings);

  }

  public async init(): Promise<void>{
    this.window.init();
  }
}
