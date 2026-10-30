import { BrowserWindow } from "electron";
import * as winston from "winston";
import { DiskInfo, GpuInfo, SystemMetrics } from "../types";
import { OsService } from "./os.service";

export const DISK_POLL_INTERVAL_SECONDS = 5 * 60;

export class SystemMetricsService {
  private diskUsages: DiskInfo[] = [];

  constructor(
    private readonly osService: OsService,
    public readonly logger: winston.Logger
  ) {}

  public getSystemMetrics(): SystemMetrics {
    const cpuInfo = this.osService.getCpuInfo();
    const memoryInfo = this.osService.getMemoryInfo();
    return {
      cpuUsage: Math.round(cpuInfo.usage * 10) / 10,
      cpuSpeedMHz: Math.round(cpuInfo.speedMHz * 10) / 10,
      cpuCoreUsages: cpuInfo.coreUsage.map((usage) =>
        Math.round(usage * 10) / 10
      ),
      cpuTemperatureC: this.osService.getCpuTemperatureC(),
      gpuTemperatureC: this.osService.getGpuTemperatureC(),
      gpuUsages: this.osService.getGpus(),
      memoryUsage:
        memoryInfo.totalBytes > 0
          ? Math.round((memoryInfo.usedBytes / memoryInfo.totalBytes) * 1000) / 10
          : 0,
      memoryUsedBytes: memoryInfo.usedBytes,
      memoryTotalBytes: memoryInfo.totalBytes,
      diskUsages: this.diskUsages,
    };
  }

  public getDiskUsages(): DiskInfo[] {
    try {
      this.diskUsages = this.osService.getDisks();
    } catch (error) {
      this.logger.warn(`Failed to refresh disk usages: ${error}`);
      this.diskUsages = [];
    }
    return this.diskUsages;
  }

  public getGpus(): GpuInfo[] {
    return this.osService.getGpus();
  }

  public broadcast(): void {
    const metrics = this.getSystemMetrics();
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send("system:metrics", metrics);
    }
  }
}
