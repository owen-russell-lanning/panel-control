import { ChildProcess, spawn } from "child_process";
import * as winston from "winston";
import type { FullscreenApp } from "../../../../../../shared/types/fullscreen-app";
import type { GamePerformanceMetrics } from "../../../../os.service";

const FPS_SAMPLE_MAX_AGE_MS = 2000;
const FPS_WINDOW_MS = 1500;
const FRAME_TIME_HISTORY_MS = 30_000;
const FRAME_TIME_HISTORY_LIMIT = 60;
const METRICS_UNAVAILABLE_GRACE_MS = 3000;

interface FpsSample {
  timestamp: number;
  frameTimeMs: number;
}

export class WindowsGameStats {
  private presentMonChild: ChildProcess | undefined;
  private presentMonProcessId: number | undefined;
  private presentMonUnavailable = false;
  private presentMonBuffer = "";
  private presentMonFrameTimeColumn = -1;
  private presentMonSamples: FpsSample[] = [];
  private lastValidMetrics: GamePerformanceMetrics | undefined;
  private lastValidMetricsGameKey: string | undefined;
  private metricsUnavailableSince: number | undefined;

  public constructor(private readonly logger: winston.Logger) {}

  public getMetrics(
    app: FullscreenApp,
    gameName: string | undefined
  ): GamePerformanceMetrics {
    const gameKey = app.steamAppId ?? gameName ?? app.processName;
    if (this.lastValidMetricsGameKey !== gameKey) {
      this.lastValidMetrics = undefined;
      this.metricsUnavailableSince = undefined;
      this.lastValidMetricsGameKey = gameKey;
    }

    const metrics = this.getPresentMonMetrics(app.processId);
    if (metrics.fps !== null) {
      this.lastValidMetrics = {
        fps: metrics.fps,
        frameTimeSamples: [...metrics.frameTimeSamples],
      };
      this.metricsUnavailableSince = undefined;
      return metrics;
    }

    const now = Date.now();
    this.metricsUnavailableSince ??= now;
    if (
      this.lastValidMetrics &&
      now - this.metricsUnavailableSince < METRICS_UNAVAILABLE_GRACE_MS
    ) {
      return {
        fps: this.lastValidMetrics.fps,
        frameTimeSamples: [...this.lastValidMetrics.frameTimeSamples],
      };
    }

    return metrics;
  }

  public stop(): void {
    this.stopPresentMon();
    this.lastValidMetrics = undefined;
    this.lastValidMetricsGameKey = undefined;
    this.metricsUnavailableSince = undefined;
  }

  private stopPresentMon(): void {
    this.presentMonChild?.kill();
    this.presentMonChild = undefined;
    this.presentMonProcessId = undefined;
    this.presentMonUnavailable = false;
    this.presentMonBuffer = "";
    this.presentMonFrameTimeColumn = -1;
    this.presentMonSamples = [];
  }

  private getPresentMonMetrics(processId: number): GamePerformanceMetrics {
    if (this.presentMonProcessId !== processId) {
      this.stopPresentMon();
      this.presentMonProcessId = processId;
    }
    if (!this.presentMonChild && !this.presentMonUnavailable) {
      this.startPresentMon(processId);
    }

    const now = Date.now();
    this.presentMonSamples = this.presentMonSamples.filter(
      (sample) => now - sample.timestamp <= FRAME_TIME_HISTORY_MS
    );
    const recentSamples = this.presentMonSamples.filter(
      (sample) => now - sample.timestamp <= FPS_WINDOW_MS
    );
    const latestSample = this.presentMonSamples[this.presentMonSamples.length - 1];
    let fps: number | null = null;
    if (
      recentSamples.length > 0 &&
      latestSample &&
      now - latestSample.timestamp <= FPS_SAMPLE_MAX_AGE_MS
    ) {
      const frameTimeTotal = recentSamples.reduce(
        (total, sample) => total + sample.frameTimeMs,
        0
      );
      fps =
        frameTimeTotal > 0
          ? Math.round((recentSamples.length * 1000) / frameTimeTotal)
          : null;
    }
    return {
      fps,
      frameTimeSamples: this.presentMonSamples
        .slice(-FRAME_TIME_HISTORY_LIMIT)
        .map((sample) => sample.frameTimeMs),
    };
  }

  private startPresentMon(processId: number): void {
    const executable = process.env.PRESENTMON_PATH || "PresentMon.exe";
    let child: ChildProcess;
    try {
      child = spawn(
        executable,
        [
          "--process_id",
          String(processId),
          "--output_stdout",
          "--no_console_stats",
          "--terminate_on_proc_exit",
        ],
        { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }
      );
    } catch (error) {
      this.presentMonUnavailable = true;
      this.logger.debug(`Unable to start PresentMon: ${error}`);
      return;
    }

    this.presentMonChild = child;
    child.stdout?.setEncoding("utf-8");
    child.stdout?.on("data", (chunk: string) => {
      this.consumePresentMonOutput(String(chunk));
    });
    child.stderr?.setEncoding("utf-8");
    child.stderr?.on("data", (chunk: string) => {
      this.logger.debug(`PresentMon: ${String(chunk).trim()}`);
    });
    child.on("error", (error) => {
      if (this.presentMonChild === child) {
        this.presentMonChild = undefined;
        this.presentMonUnavailable = true;
      }
      this.logger.debug(`PresentMon is unavailable: ${error}`);
    });
    child.on("exit", (code) => {
      if (this.presentMonChild === child) {
        this.presentMonChild = undefined;
        this.presentMonUnavailable = true;
      }
      if (code && code !== 0) {
        this.logger.debug(`PresentMon exited with code ${code}`);
      }
    });
  }

  private consumePresentMonOutput(chunk: string): void {
    this.presentMonBuffer += chunk;
    const lines = this.presentMonBuffer.split(/\r?\n/);
    this.presentMonBuffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line) {
        continue;
      }
      const columns = this.parseCsvLine(line);
      if (this.presentMonFrameTimeColumn < 0) {
        this.presentMonFrameTimeColumn = columns.findIndex(
          (column) => column.trim().toLowerCase() === "msbetweenpresents"
        );
        continue;
      }
      const frameTimeMs = Number(columns[this.presentMonFrameTimeColumn]);
      if (!Number.isFinite(frameTimeMs) || frameTimeMs <= 0) {
        continue;
      }
      this.presentMonSamples.push({ timestamp: Date.now(), frameTimeMs });
    }
  }

  private parseCsvLine(line: string): string[] {
    const columns: string[] = [];
    let value = "";
    let insideQuotes = false;
    for (let index = 0; index < line.length; index += 1) {
      const character = line[index];
      if (character === '"') {
        if (insideQuotes && line[index + 1] === '"') {
          value += '"';
          index += 1;
        } else {
          insideQuotes = !insideQuotes;
        }
      } else if (character === "," && !insideQuotes) {
        columns.push(value);
        value = "";
      } else {
        value += character;
      }
    }
    columns.push(value);
    return columns;
  }
}
