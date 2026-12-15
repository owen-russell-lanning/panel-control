import { ChildProcess, execFile, spawn } from "child_process";
import * as fs from "fs";
import * as path from "path";
import * as winston from "winston";
import type { FullscreenApp } from "../../../../../../shared/types/fullscreen-app";
import type { GamePerformanceMetrics } from "../../../../os.service";

const FPS_SAMPLE_MAX_AGE_MS = 2000;
const FPS_WINDOW_MS = 1500;
const FRAME_TIME_BUCKET_MS = 500;
const FRAME_TIME_HISTORY_MS = 30_000;
const FRAME_TIME_HISTORY_LIMIT = 60;
const METRICS_UNAVAILABLE_GRACE_MS = 3000;
const PRESENTMON_SESSION_NAME = "panel-control";
const PRESENTMON_CONSOLE_EXE_REGEX = /^presentmon(?:[-_].+)?\.exe$/i;

function isExistingFile(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function findPresentMonConsoleInDir(directory: string): string | undefined {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(directory, { withFileTypes: true });
  } catch {
    return undefined;
  }

  const matches = entries
    .filter(
      (entry) =>
        entry.isFile() &&
        PRESENTMON_CONSOLE_EXE_REGEX.test(entry.name) &&
        entry.name.toLowerCase() !== "presentmonui.exe"
    )
    .map((entry) => entry.name)
    .sort((left, right) => right.localeCompare(left));

  const exactMatch = matches.find(
    (name) => name.toLowerCase() === "presentmon.exe"
  );
  const selected = exactMatch ?? matches[0];
  return selected ? path.join(directory, selected) : undefined;
}

export function resolvePresentMonExecutable(): string | undefined {
  const configuredPath = process.env.PRESENTMON_PATH?.trim();
  if (configuredPath && isExistingFile(configuredPath)) {
    return configuredPath;
  }

  const programFileRoots = [
    process.env.ProgramFiles,
    process.env["ProgramFiles(x86)"],
    process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "Programs")
      : undefined,
    "C:\\Program Files",
    "C:\\Program Files (x86)",
  ].filter((root): root is string => Boolean(root));

  const consoleCandidates = programFileRoots.map((root) =>
    path.join(root, "Intel", "PresentMon", "PresentMonConsoleApplication")
  );

  const pathDirs = (process.env.PATH ?? "")
    .split(path.delimiter)
    .map((dir) => dir.trim().replace(/^"|"$/g, ""))
    .filter(Boolean);

  for (const dir of pathDirs) {
    if (path.basename(dir).toLowerCase() === "presentmonapplication") {
      consoleCandidates.push(
        path.join(path.dirname(dir), "PresentMonConsoleApplication")
      );
    }
  }

  const seenDirs = new Set<string>();
  const orderedDirs: string[] = [];
  for (const dir of [...consoleCandidates, ...pathDirs]) {
    if (path.basename(dir).toLowerCase() === "presentmonapplication") {
      continue;
    }
    const normalized = path.normalize(dir).toLowerCase();
    if (seenDirs.has(normalized)) {
      continue;
    }
    seenDirs.add(normalized);
    orderedDirs.push(dir);
  }

  for (const dir of orderedDirs) {
    const found = findPresentMonConsoleInDir(dir);
    if (found) {
      return found;
    }
  }

  return undefined;
}

interface FpsSample {
  timestamp: number;
  frameTimeMs: number;
}

interface FrameTimeBucket {
  bucketIndex: number;
  totalFrameTimeMs: number;
  sampleCount: number;
  updatedAt: number;
}

export class WindowsGameStats {
  private presentMonChild: ChildProcess | undefined;
  private presentMonProcessId: number | undefined;
  private presentMonExecutable: string | undefined;
  private presentMonUnavailable = false;
  private isStartingPresentMon = false;
  private hasActiveSession = false;
  private sessionCleanupPromise: Promise<void> | undefined;
  private presentMonBuffer = "";
  private presentMonFrameTimeColumn = -1;
  private presentMonTimeColumn = -1;
  private presentMonTimeIsSeconds = false;
  private presentMonStartedAt = 0;
  private presentMonSamples: FpsSample[] = [];
  private presentMonFrameTimeBuckets: FrameTimeBucket[] = [];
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
    if (this.hasActiveSession && this.presentMonExecutable) {
      this.hasActiveSession = false;
      this.terminatePresentMonSession(this.presentMonExecutable);
    }
    this.lastValidMetrics = undefined;
    this.lastValidMetricsGameKey = undefined;
    this.metricsUnavailableSince = undefined;
  }

  private stopPresentMon(): void {
    this.presentMonChild?.kill();
    this.presentMonChild = undefined;
    this.presentMonProcessId = undefined;
    this.presentMonUnavailable = false;
    this.isStartingPresentMon = false;
    this.presentMonBuffer = "";
    this.presentMonFrameTimeColumn = -1;
    this.presentMonTimeColumn = -1;
    this.presentMonTimeIsSeconds = false;
    this.presentMonStartedAt = 0;
    this.presentMonSamples = [];
    this.presentMonFrameTimeBuckets = [];
  }

  private getPresentMonMetrics(processId: number): GamePerformanceMetrics {
    if (this.presentMonProcessId !== processId) {
      this.stopPresentMon();
      this.presentMonProcessId = processId;
    }
    if (
      !this.presentMonChild &&
      !this.presentMonUnavailable &&
      !this.isStartingPresentMon
    ) {
      this.startPresentMon(processId);
    }

    const now = Date.now();
    this.presentMonSamples = this.presentMonSamples.filter(
      (sample) => now - sample.timestamp <= FPS_SAMPLE_MAX_AGE_MS
    );
    this.presentMonFrameTimeBuckets = this.presentMonFrameTimeBuckets.filter(
      (bucket) => now - bucket.updatedAt <= FRAME_TIME_HISTORY_MS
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
      frameTimeSamples: this.presentMonFrameTimeBuckets
        .slice(-FRAME_TIME_HISTORY_LIMIT)
        .map((bucket) => bucket.totalFrameTimeMs / bucket.sampleCount),
    };
  }

  private startPresentMon(processId: number): void {
    if (this.sessionCleanupPromise) {
      this.isStartingPresentMon = true;
      void this.sessionCleanupPromise.finally(() => {
        this.isStartingPresentMon = false;
        if (
          this.presentMonProcessId === processId &&
          !this.presentMonChild &&
          !this.presentMonUnavailable
        ) {
          this.spawnPresentMon(processId);
        }
      });
      return;
    }

    this.spawnPresentMon(processId);
  }

  private spawnPresentMon(processId: number): void {
    const executable = resolvePresentMonExecutable();
    if (!executable) {
      this.presentMonUnavailable = true;
      this.logger.warn("PresentMon console executable was not found");
      return;
    }

    this.presentMonExecutable = executable;
    let child: ChildProcess;
    try {
      child = spawn(
        executable,
        [
          "--session_name",
          PRESENTMON_SESSION_NAME,
          "--stop_existing_session",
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
      this.logger.warn(`Unable to start PresentMon: ${error}`);
      return;
    }

    this.presentMonChild = child;
    this.presentMonStartedAt = Date.now();
    this.hasActiveSession = true;
    let stderrOutput = "";
    child.stdout?.setEncoding("utf-8");
    child.stdout?.on("data", (chunk: string) => {
      this.consumePresentMonOutput(String(chunk));
    });
    child.stderr?.setEncoding("utf-8");
    child.stderr?.on("data", (chunk: string) => {
      const text = String(chunk).trim();
      if (text) {
        stderrOutput = `${stderrOutput}\n${text}`.slice(-2000).trim();
        this.logger.debug(`PresentMon: ${text}`);
      }
    });
    child.on("error", (error) => {
      if (this.presentMonChild === child) {
        this.presentMonChild = undefined;
        this.presentMonUnavailable = true;
        this.hasActiveSession = false;
      }
      this.logger.warn(`PresentMon is unavailable: ${error}`);
    });
    child.on("exit", (code) => {
      if (this.presentMonChild === child) {
        this.presentMonChild = undefined;
        this.presentMonUnavailable = true;
        this.hasActiveSession = false;
      }
      if (code && code !== 0) {
        const details = stderrOutput ? ` (${stderrOutput})` : "";
        this.logger.warn(`PresentMon exited with code ${code}${details}`);
      }
    });
  }

  private terminatePresentMonSession(executable: string): void {
    const cleanup = new Promise<void>((resolve) => {
      execFile(
        executable,
        ["--session_name", PRESENTMON_SESSION_NAME, "--terminate_existing_session"],
        { windowsHide: true },
        () => resolve()
      );
    });
    this.sessionCleanupPromise = cleanup.finally(() => {
      if (this.sessionCleanupPromise === cleanup) {
        this.sessionCleanupPromise = undefined;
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
        const normalizedColumns = columns.map((column) =>
          column.trim().toLowerCase()
        );
        this.presentMonFrameTimeColumn =
          normalizedColumns.indexOf("msbetweenpresents");
        const timeInMsColumn = normalizedColumns.indexOf("timeinms");
        if (timeInMsColumn >= 0) {
          this.presentMonTimeColumn = timeInMsColumn;
          this.presentMonTimeIsSeconds = false;
        } else {
          this.presentMonTimeColumn = normalizedColumns.indexOf("timeinseconds");
          this.presentMonTimeIsSeconds = this.presentMonTimeColumn >= 0;
        }
        continue;
      }
      const frameTimeMs = Number(columns[this.presentMonFrameTimeColumn]);
      if (!Number.isFinite(frameTimeMs) || frameTimeMs <= 0) {
        continue;
      }
      const now = Date.now();
      this.presentMonSamples.push({ timestamp: now, frameTimeMs });
      this.recordFrameTimeBucket(columns, frameTimeMs, now);
    }
  }

  private recordFrameTimeBucket(
    columns: string[],
    frameTimeMs: number,
    now: number
  ): void {
    let sampleTimeMs = now - this.presentMonStartedAt;
    if (this.presentMonTimeColumn >= 0) {
      const rawTime = Number(columns[this.presentMonTimeColumn]);
      if (Number.isFinite(rawTime) && rawTime >= 0) {
        sampleTimeMs = this.presentMonTimeIsSeconds ? rawTime * 1000 : rawTime;
      }
    }

    const bucketIndex = Math.max(
      0,
      Math.floor(sampleTimeMs / FRAME_TIME_BUCKET_MS)
    );
    const lastBucket =
      this.presentMonFrameTimeBuckets[
        this.presentMonFrameTimeBuckets.length - 1
      ];
    if (lastBucket?.bucketIndex === bucketIndex) {
      lastBucket.totalFrameTimeMs += frameTimeMs;
      lastBucket.sampleCount += 1;
      lastBucket.updatedAt = now;
      return;
    }

    const existingBucket = this.presentMonFrameTimeBuckets.find(
      (bucket) => bucket.bucketIndex === bucketIndex
    );
    if (existingBucket) {
      existingBucket.totalFrameTimeMs += frameTimeMs;
      existingBucket.sampleCount += 1;
      existingBucket.updatedAt = now;
      return;
    }

    this.presentMonFrameTimeBuckets.push({
      bucketIndex,
      totalFrameTimeMs: frameTimeMs,
      sampleCount: 1,
      updatedAt: now,
    });
    if (
      lastBucket &&
      bucketIndex < lastBucket.bucketIndex
    ) {
      this.presentMonFrameTimeBuckets.sort(
        (left, right) => left.bucketIndex - right.bucketIndex
      );
    }
    if (this.presentMonFrameTimeBuckets.length > FRAME_TIME_HISTORY_LIMIT) {
      this.presentMonFrameTimeBuckets = this.presentMonFrameTimeBuckets.slice(
        -FRAME_TIME_HISTORY_LIMIT
      );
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
