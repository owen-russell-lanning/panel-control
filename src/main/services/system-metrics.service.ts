import { BrowserWindow } from "electron";
import * as winston from "winston";
import { DiskInfo, GpuInfo, SystemMetrics } from "../../shared/types";
import { OsService } from "./os.service";

export const DISK_POLL_INTERVAL_SECONDS = 5 * 60;
export const DISK_POLL_RETRY_INTERVAL_SECONDS = 10;

export class SystemMetricsService {
  private diskUsages: DiskInfo[] = [];
  private hasLoadedDiskUsages = false;

  constructor(
    private readonly osService: OsService,
    public readonly logger: winston.Logger
  ) {}

  public async getSystemMetrics(): Promise<SystemMetrics> {
    const [cpuInfo, memoryInfo, gpuUsages, hostname] = await Promise.all([
      this.osService.getCpuInfo(),
      this.osService.getMemoryInfo(),
      this.osService.getGpus(),
      this.osService.getHostname(),
    ]);
    const gpuTemperatures = gpuUsages
      .map((gpu) => gpu.gpuTemperatureC)
      .filter((temp): temp is number => temp !== null && temp !== undefined);
    const gpuTemperatureC =
      gpuTemperatures.length > 0
        ? Math.max(...gpuTemperatures)
        : null;
    return {
      cpuUsage: Math.round(cpuInfo.usage * 10) / 10,
      cpuSpeedMHz: Math.round(cpuInfo.speedMHz * 10) / 10,
      cpuCoreUsages: cpuInfo.coreUsage.map((usage) =>
        Math.round(usage * 10) / 10
      ),
      cpuTemperatureC: cpuInfo.cpuTemperatureC ?? null,
      hostname,
      gpuTemperatureC,
      gpuUsages,
      memoryUsage:
        memoryInfo.totalBytes > 0
          ? Math.round((memoryInfo.usedBytes / memoryInfo.totalBytes) * 1000) / 10
          : 0,
      memoryUsedBytes: memoryInfo.usedBytes,
      memoryTotalBytes: memoryInfo.totalBytes,
      diskUsages: this.diskUsages,
    };
  }

  public async getDiskUsages(): Promise<DiskInfo[]> {
    try {
      this.diskUsages = await this.osService.getDisks();

      this.hasLoadedDiskUsages = true;
    } catch (error) {
      this.logger.warn(`Failed to refresh disk usages: ${error}`);
    }
    return this.diskUsages;
  }

  public getDiskPollIntervalSeconds(): number {
    return this.hasLoadedDiskUsages
      ? DISK_POLL_INTERVAL_SECONDS
      : DISK_POLL_RETRY_INTERVAL_SECONDS;
  }

  public getGpus(): Promise<GpuInfo[]> {
    return Promise.resolve(this.osService.getGpus());
  }

  public async broadcast(): Promise<void> {
    const metrics = await this.getSystemMetrics();
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send("system:metrics", metrics);
    }
  }
}
