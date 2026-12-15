import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as winston from "winston";
import type { FullscreenApp } from "../../../../../../shared/types/fullscreen-app";
import type { GamePerformanceMetrics } from "../../../../os.service";

const FRAME_TIME_HISTORY_LIMIT = 60;
const METRICS_UNAVAILABLE_GRACE_MS = 3000;

export class ArchGameStats {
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

    const metrics = this.getMangoHudMetrics(app, gameName);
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
    this.lastValidMetrics = undefined;
    this.lastValidMetricsGameKey = undefined;
    this.metricsUnavailableSince = undefined;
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
      return matchingFile?.filePath ?? freshFiles[0]?.filePath ?? null;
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
