import * as winston from "winston";

export class PollWorker {
  private timeout?: NodeJS.Timeout;

  constructor(
    private readonly getIntervalSeconds: () => number,
    public readonly logger: winston.Logger,
    private readonly onTick: () => void
  ) {}

  public start(): void {
    if (this.timeout) {
      return;
    }
    const pollSeconds = this.getIntervalSeconds();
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
    this.timeout = setTimeout(() => {
      this.tick();
      this.scheduleNext(intervalMs);
    }, intervalMs);
  }

  private tick(): void {
    this.onTick();
  }
}
