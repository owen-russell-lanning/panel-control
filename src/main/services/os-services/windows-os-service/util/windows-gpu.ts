import type { GpuInfo } from "../../../../../shared/types/gpu-info";
import { LibreHardwareWrapper } from "./libre-hardware-wrapper";

const MB_TO_BYTES = 1024 * 1024;

export class WindowsGpu {
  private readonly wrapper: LibreHardwareWrapper;

  constructor(wrapper: LibreHardwareWrapper) {
    this.wrapper = wrapper;
  }

  public async getGpus(): Promise<GpuInfo[]> {
    const sensors = this.wrapper.getGpuSensors();

    return sensors.map((gpu, index) => ({
      id: `gpu${index}`,
      label: gpu.name,
      usage: gpu.usage ?? null,
      memoryUsedBytes:
        gpu.memoryUsedMB !== null ? gpu.memoryUsedMB * MB_TO_BYTES : null,
      memoryTotalBytes:
        gpu.memoryTotalMB !== null ? gpu.memoryTotalMB * MB_TO_BYTES : 0,
      gpuTemperatureC: gpu.temperatureC ?? null,
    }));
  }
}
