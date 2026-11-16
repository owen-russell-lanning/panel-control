export interface GpuInfo {
  id: string;
  label: string;
  usage: number | null;
  memoryUsedBytes: number | null;
  memoryTotalBytes: number;
  gpuTemperatureC?: number | null;
}

export interface LspciEntry {
  name: string;
  subsystem: string | null;
}