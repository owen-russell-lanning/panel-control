import * as winston from "winston";
import { clampPollSeconds } from "../utils/settings.util";
import { SettingsService } from "./settings.service";

export class PollWorker {
  private timeout?: NodeJS.Timeout;
  private epoch = 0;

  constructor(
    private readonly settingsService: SettingsService,
    public readonly logger: winston.Logger,
    private readonly onTick: () => void
  ) {}

  public start(): void {
    if (this.timeout) {
      return;
    }
    this.epoch = Date.now();
    const pollSeconds = clampPollSeconds(this.settingsService.getSettings().pollSeconds);
    this.scheduleNext(pollSeconds * 1000);
    this.logger.info(`Poll worker started with interval of ${pollSeconds}s`);
  }

  public stop(): void {
    if (!this.timeout) {
      return;
    }
    clearTimeout(this.timeout);
    this.timeout = undefined;
    this.logger.info("Poll worker stopped");
  }

  public reload(): void {
    this.stop();
    this.start();
  }

  private scheduleNext(intervalMs: number): void {
    const elapsed = Date.now() - this.epoch;
    const delay = intervalMs - (elapsed % intervalMs);
    this.timeout = setTimeout(() => {
      this.tick();
      this.scheduleNext(intervalMs);
    }, delay);
  }

  private tick(): void {
    this.onTick();
  }
}
