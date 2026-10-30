export interface GpuInfo {
  id: string;
  label: string;
  usage: number | null;
  memoryUsedBytes: number | null;
  memoryTotalBytes: number;
}
