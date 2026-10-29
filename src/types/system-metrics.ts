import { DiskInfo } from "./disk-info";

export interface SystemMetrics {
  cpuUsage: number;
  cpuSpeedMHz: number;
  cpuCoreUsages: number[];
  cpuTemperatureC: number | null;
  gpuTemperatureC: number | null;
  memoryUsage: number;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  diskUsages: DiskInfo[];
}
