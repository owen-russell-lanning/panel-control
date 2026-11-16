import * as winston from "winston";

export class PollWorker {
  private timeout?: NodeJS.Timeout;
  private isStarted = false;
  private isTicking = false;

  constructor(
    private readonly getIntervalSeconds: () => number,
    public readonly logger: winston.Logger,
    private readonly onTick: () => void | Promise<void>
  ) {}

  public start(): void {
    if (this.isStarted) {
      return;
    }
    this.isStarted = true;
    const pollSeconds = this.getIntervalSeconds();
    this.scheduleNext();
    this.logger.info(`Poll worker started with interval of ${pollSeconds}s`);
  }

  public stop(): void {
    if (!this.isStarted) {
      return;
    }
    this.isStarted = false;
    if (this.timeout) {
      clearTimeout(this.timeout);
      this.timeout = undefined;
    }
    this.logger.info("Poll worker stopped");
  }

  public reload(): void {
    this.stop();
    this.start();
  }

  private scheduleNext(): void {
    if (!this.isStarted || this.isTicking || this.timeout) {
      return;
    }
    this.timeout = setTimeout(() => {
      this.timeout = undefined;
      this.isTicking = true;
      void Promise.resolve()
        .then(() => this.onTick())
        .catch((error: unknown) => {
          this.logger.warn(`Poll tick failed: ${error}`);
        })
        .finally(() => {
          this.isTicking = false;
          this.scheduleNext();
        });
    }, this.getIntervalSeconds() * 1000);
  }
}
