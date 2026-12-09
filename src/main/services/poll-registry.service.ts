import * as winston from "winston";
import { PollWorker } from "./poll-worker.service";

interface PollRegistration {
  intervalSeconds: () => number;
  onTick: () => void | Promise<void>;
  onStop?: () => void;
  alwaysOn?: boolean;
}

interface PollEntry {
  worker: PollWorker;
  alwaysOn: boolean;
  onStop?: () => void;
}

export class PollRegistry {
  private readonly entries = new Map<string, PollEntry>();
  private segmentNeeds = new Set<string>();
  private isStarted = false;
  private isPaused = false;

  constructor(private readonly logger: winston.Logger) {}

  public register(key: string, registration: PollRegistration): void {
    if (this.entries.has(key)) {
      throw new Error(`Poll key "${key}" is already registered`);
    }
    this.entries.set(key, {
      alwaysOn: registration.alwaysOn ?? false,
      onStop: registration.onStop,
      worker: new PollWorker(
        registration.intervalSeconds,
        this.logger.child({ service: key }),
        registration.onTick
      ),
    });
    this.apply();
  }

  public setSegmentNeeds(needs: string[]): void {
    this.segmentNeeds = new Set(needs);
    this.apply();
  }

  public start(): void {
    this.isStarted = true;
    this.apply();
  }

  public stop(): void {
    if (!this.isStarted) {
      return;
    }
    this.isStarted = false;
    for (const entry of this.entries.values()) {
      entry.worker.stop();
      entry.onStop?.();
    }
  }

  public setPaused(isPaused: boolean): void {
    if (this.isPaused === isPaused) {
      return;
    }
    this.isPaused = isPaused;
    this.apply();
  }

  public reload(): void {
    for (const [key, entry] of this.entries) {
      if (this.shouldRun(key, entry)) {
        entry.worker.reload();
      }
    }
  }

  private apply(): void {
    if (!this.isStarted) {
      return;
    }
    for (const [key, entry] of this.entries) {
      if (this.shouldRun(key, entry)) {
        entry.worker.start();
      } else {
        entry.worker.stop();
        entry.onStop?.();
      }
    }
  }

  private shouldRun(key: string, entry: PollEntry): boolean {
    return (
      this.isStarted &&
      !this.isPaused &&
      (entry.alwaysOn || this.segmentNeeds.has(key))
    );
  }
}
