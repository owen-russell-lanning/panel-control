import { ChildProcess, spawn } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as winston from "winston";
import { FullscreenApp } from "../../shared/types";

const FPS_SAMPLE_MAX_AGE_MS = 2000;
const FPS_WINDOW_MS = 1500;
const FRAME_TIME_HISTORY_MS = 30_000;
const FRAME_TIME_HISTORY_LIMIT = 60;
const METRICS_UNAVAILABLE_GRACE_MS = 3000;

interface FpsSample {
  timestamp: number;
  frameTimeMs: number;
}

export interface GamePerformanceMetrics {
  fps: number | null;
  frameTimeSamples: number[];
}

export class GameFpsService {
  private presentMonChild: ChildProcess | undefined;
  private presentMonProcessId: number | undefined;
  private presentMonUnavailable = false;
  private presentMonBuffer = "";
  private presentMonFrameTimeColumn = -1;
  private presentMonSamples: FpsSample[] = [];
  private lastValidMetrics: GamePerformanceMetrics | undefined;
  private lastValidMetricsGameKey: string | undefined;
  private metricsUnavailableSince: number | undefined;

  constructor(public readonly logger: winston.Logger) {}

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

    const metrics =
      process.platform === "win32"
        ? this.getPresentMonMetrics(app.processId)
        : process.platform === "linux"
          ? this.getMangoHudMetrics(app, gameName)
          : { fps: null, frameTimeSamples: [] };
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

  private getMangoHudMetrics(
    app: FullscreenApp,
    gameName: string | undefined
  ): GamePerformanceMetrics {
    const environment = this.readProcessEnvironment(app.processId) ?? {};

    const configFiles = this.getMangoHudConfigFiles(app, environment);
    const configValues = [
      environment.MANGOHUD_CONFIG ?? "",
      ...configFiles.map((configFile) => this.readFile(configFile)),
    ];
    const outputFile = this.getConfigValue(configValues, "output_file");
    const outputFolder =
      this.getConfigValue(configValues, "output_folder") ??
      path.join(
        os.homedir(),
        ".local",
        "share",
        "panel-control",
        "mangohud"
      );
    if (!outputFile && !outputFolder) {
      return { fps: null, frameTimeSamples: [] };
    }
    let logPath: string | null;
    if (outputFile) {
      logPath = this.expandHome(outputFile);
    } else if (outputFolder) {
      const expandedOutputFolder = this.expandHome(outputFolder);
      try {
        fs.mkdirSync(expandedOutputFolder, { recursive: true });
      } catch (error) {
        this.logger.debug(`Unable to create MangoHud output folder: ${error}`);
        return { fps: null, frameTimeSamples: [] };
      }
      logPath =
        this.getOpenMangoHudLog(app.processId, expandedOutputFolder) ??
        this.getLatestMangoHudLog(
          expandedOutputFolder,
          app.processName,
          gameName
        );
    } else {
      return { fps: null, frameTimeSamples: [] };
    }
    if (!logPath) {
      return { fps: null, frameTimeSamples: [] };
    }

    try {
      const stats = fs.statSync(logPath);
      if (Date.now() - stats.mtimeMs > 15_000 || stats.size === 0) {
        return { fps: null, frameTimeSamples: [] };
      }
      return this.readMangoHudLogMetrics(logPath, stats.size);
    } catch (error) {
      this.logger.debug(`Unable to read MangoHud log: ${error}`);
      return { fps: null, frameTimeSamples: [] };
    }
  }

  private getOpenMangoHudLog(
    processId: number,
    outputFolder: string
  ): string | null {
    try {
      const openFiles = fs.readdirSync(`/proc/${processId}/fd`);
      for (const descriptor of openFiles) {
        let filePath: string;
        try {
          filePath = fs.readlinkSync(`/proc/${processId}/fd/${descriptor}`);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === "ENOENT") {
            continue;
          }
          throw error;
        }
        if (!/\.csv$/i.test(filePath)) {
          continue;
        }
        const relativePath = path.relative(outputFolder, filePath);
        if (
          relativePath === "" ||
          (!relativePath.startsWith(`..${path.sep}`) &&
            relativePath !== ".." &&
            !path.isAbsolute(relativePath))
        ) {
          return filePath;
        }
      }
    } catch (error) {
      this.logger.debug(
        `Unable to inspect MangoHud files for process ${processId}: ${error}`
      );
    }
    return null;
  }

  private readProcessEnvironment(
    processId: number
  ): Record<string, string> | null {
    try {
      const environment: Record<string, string> = {};
      for (const entry of fs
        .readFileSync(`/proc/${processId}/environ`)
        .toString("utf-8")
        .split("\0")) {
        const separator = entry.indexOf("=");
        if (separator > 0) {
          environment[entry.slice(0, separator)] = entry.slice(separator + 1);
        }
      }
      return environment;
    } catch (error) {
      this.logger.debug(`Unable to read game process environment: ${error}`);
      return null;
    }
  }

  private getMangoHudConfigFiles(
    app: FullscreenApp,
    environment: Record<string, string>
  ): string[] {
    const configDirectory = path.join(os.homedir(), ".config", "MangoHud");
    const executableName = path.basename(app.processName);
    const wineExecutableName = executableName.replace(/\.exe$/i, "");
    const candidates = [
      environment.MANGOHUD_CONFIGFILE,
      path.join(path.dirname(app.executablePath), "MangoHud.conf"),
      path.join(configDirectory, `${executableName}.conf`),
      path.join(configDirectory, `wine-${wineExecutableName}.conf`),
      path.join(configDirectory, "MangoHud.conf"),
    ].filter((candidate): candidate is string => Boolean(candidate));
    return [...new Set(candidates.map((candidate) => this.expandHome(candidate)))];
  }

  private getLatestMangoHudLog(
    outputFolder: string,
    processName: string,
    gameName: string | undefined
  ): string | null {
    const identifiers = [processName, gameName]
      .filter((name): name is string => Boolean(name))
      .map((name) => name.toLowerCase());
    try {
      const files = fs
        .readdirSync(outputFolder, { withFileTypes: true })
        .filter((entry) => entry.isFile() && /\.csv$/i.test(entry.name))
        .map((entry) => path.join(outputFolder, entry.name))
        .map((filePath) => ({
          filePath,
          modifiedAt: fs.statSync(filePath).mtimeMs,
        }))
        .sort((left, right) => right.modifiedAt - left.modifiedAt);
      const freshFiles = files.filter(
        ({ modifiedAt }) => Date.now() - modifiedAt <= 15_000
      );
      const matchingFile = freshFiles.find(({ filePath }) =>
        identifiers.some((identifier) =>
          path.basename(filePath).toLowerCase().includes(identifier)
        )
      );
      return matchingFile?.filePath ??
        freshFiles[0]?.filePath ??
        null;
    } catch (error) {
      this.logger.debug(`Unable to enumerate MangoHud logs: ${error}`);
      return null;
    }
  }

  private readMangoHudLogMetrics(
    filePath: string,
    fileSize: number
  ): GamePerformanceMetrics {
    const descriptor = fs.openSync(filePath, "r");
    try {
      const headerBuffer = Buffer.alloc(Math.min(fileSize, 8192));
      fs.readSync(descriptor, headerBuffer, 0, headerBuffer.length, 0);
      const headers = headerBuffer
        .toString("utf-8")
        .split(/\r?\n/)
        .map((line) => this.parseCsvLine(line));
      const header = headers.find((columns) =>
        columns.some((column) => /^fps(?:\s*\(.*\))?$/i.test(column.trim()))
      );
      if (!header) {
        return { fps: null, frameTimeSamples: [] };
      }
      const fpsColumn = header.findIndex((column) =>
        /^fps(?:\s*\(.*\))?$/i.test(column.trim())
      );
      const frameTimeColumn = header.findIndex((column) =>
        /^frametime(?:\s*\(.*\))?$/i.test(column.trim())
      );

      const tailSize = Math.min(fileSize, 65_536);
      const tailBuffer = Buffer.alloc(tailSize);
      fs.readSync(descriptor, tailBuffer, 0, tailSize, fileSize - tailSize);
      const rows = tailBuffer
        .toString("utf-8")
        .split(/\r?\n/)
        .filter(Boolean);
      const frameTimeSamples: number[] = [];
      let fps: number | null = null;
      for (let index = rows.length - 1; index >= 0; index -= 1) {
        const columns = this.parseCsvLine(rows[index]);
        if (frameTimeColumn >= 0) {
          const frameTimeMs = Number(columns[frameTimeColumn]);
          if (Number.isFinite(frameTimeMs) && frameTimeMs > 0) {
            frameTimeSamples.push(frameTimeMs);
          }
        }
        const sampleFps = Number(columns[fpsColumn]);
        if (fps === null && Number.isFinite(sampleFps) && sampleFps > 0) {
          fps = Math.round(sampleFps);
        }
      }
      return {
        fps,
        frameTimeSamples: frameTimeSamples
          .reverse()
          .slice(-FRAME_TIME_HISTORY_LIMIT),
      };
    } finally {
      fs.closeSync(descriptor);
    }
  }

  private getConfigValue(
    configValues: string[],
    key: string
  ): string | undefined {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    for (const config of configValues) {
      const value = new RegExp(
        `(?:^|[,\\r\\n])\\s*${escapedKey}\\s*=\\s*("[^"]*"|[^,\\r\\n\\s]+)`,
        "im"
      ).exec(config)?.[1];
      if (value) {
        return value.trim().replace(/^"|"$/g, "");
      }
    }
    return undefined;
  }

  private readFile(filePath: string): string {
    try {
      return fs.readFileSync(filePath, "utf-8");
    } catch {
      return "";
    }
  }

  private expandHome(value: string): string {
    return value
      .replace(/^~(?=$|[\\/])/, os.homedir())
      .replace(/\$HOME(?=$|[\\/])/, os.homedir());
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
