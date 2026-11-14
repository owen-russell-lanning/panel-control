import { DiskInfo } from "./disk-info";
import { GpuInfo } from "./gpu-info";

export interface SystemMetrics {
  cpuUsage: number;
  cpuSpeedMHz: number;
  cpuCoreUsages: number[];
  cpuTemperatureC: number | null;
  gpuTemperatureC: number | null;
  gpuUsages: GpuInfo[];
  memoryUsage: number;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  diskUsages: DiskInfo[];
  hostname?: string;
}
