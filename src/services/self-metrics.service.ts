import { app, BrowserWindow } from "electron";
import * as winston from "winston";
import { AppMetrics } from "../types";

export class SelfMetricsService {
  public constructor(public readonly logger: winston.Logger) {}

  public getSelfMetrics(): AppMetrics {
    let cpuUsage = 0;
    let memoryBytes = 0;
    for (const processMetric of app.getAppMetrics()) {
      cpuUsage += processMetric.cpu.percentCPUUsage;
      memoryBytes += processMetric.memory.workingSetSize * 1024;
    }
    return {
      cpuUsage: Math.min(100, Math.round(cpuUsage * 10) / 10),
      memoryBytes,
    };
  }

  public broadcast(): void {
    const metrics = this.getSelfMetrics();
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send("app:metrics", metrics);
    }
  }
}
