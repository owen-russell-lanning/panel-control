import { DiskInfo } from "./disk-info";

export interface SystemMetrics {
  cpuUsage: number;
  cpuSpeedMHz: number;
  cpuCoreUsages: number[];
  memoryUsage: number;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  diskUsages: DiskInfo[];
}
