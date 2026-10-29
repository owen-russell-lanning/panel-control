import { BrowserWindow } from "electron";
import * as winston from "winston";
import { DiskInfo, GpuInfo, SystemMetrics } from "../types";
import { OsService } from "./os.service";

const DISK_CACHE_TTL_MS = 5 * 60 * 1000;

export class SystemMetricsService {
  private diskUsages: DiskInfo[] = [];
  private diskCacheExpiresAt = 0;

  constructor(
    private readonly osService: OsService,
    public readonly logger: winston.Logger
  ) {}

  public collect(): SystemMetrics {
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
      diskUsages: this.getDiskUsages(),
    };
  }

  public getDiskUsages(): DiskInfo[] {
    if (Date.now() < this.diskCacheExpiresAt) {
      return this.diskUsages;
    }
    try {
      this.diskUsages = this.osService.getDisks();
    } catch (error) {
      this.logger.warn(`Failed to refresh disk usage cache: ${error}`);
      this.diskUsages = [];
    }
    this.diskCacheExpiresAt = Date.now() + DISK_CACHE_TTL_MS;
    return this.diskUsages;
  }

  public getGpus(): GpuInfo[] {
    return this.osService.getGpus();
  }

  public broadcast(): void {
    const metrics = this.collect();
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send("system:metrics", metrics);
    }
  }
}
