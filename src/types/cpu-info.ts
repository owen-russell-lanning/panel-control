export interface CpuInfo {
  usage: number;
  speedMHz: number;
  coreUsage: number[];
  cpuTemperatureC?: number | null;
}

export interface CpuTimes {
  idle: number;
  total: number;
}