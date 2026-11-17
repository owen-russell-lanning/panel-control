import { app, BrowserWindow } from "electron";
import * as winston from "winston";
import { AppMetrics } from "../../shared/types";
import { OsService } from "./os.service";

export class SelfMetricsService {
  public constructor(
    private readonly osService: OsService,
    public readonly logger: winston.Logger
  ) {}

  public async getSelfMetrics(): Promise<AppMetrics> {
    const metrics = app.getAppMetrics();
    let cpuUsage = 0;
    let memoryBytes = 0;
    for (const processMetric of metrics) {
      cpuUsage += processMetric.cpu.percentCPUUsage;
      memoryBytes += processMetric.memory.workingSetSize * 1024;
    }
    try {
      memoryBytes += await this.osService.getProcessMemoryBytes();
    } catch (error) {
      this.logger.warn(`Failed to read Rust host memory usage: ${error}`);
    }
    return {
      cpuUsage: Math.min(100, Math.round(cpuUsage * 10) / 10),
      memoryBytes,
    };
  }

  public async broadcast(): Promise<void> {
    const metrics = await this.getSelfMetrics();
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send("app:metrics", metrics);
    }
  }
}
