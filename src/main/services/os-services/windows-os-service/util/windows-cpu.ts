import type { CpuInfo } from "../../../../../shared/types/cpu-info";
import { LibreHardwareWrapper } from "./libre-hardware-wrapper";

export class WindowsCpu {
  private readonly wrapper: LibreHardwareWrapper;

  constructor(wrapper: LibreHardwareWrapper) {
    this.wrapper = wrapper;
  }

  public async getCpuInfo(): Promise<CpuInfo> {
    const sensors = await this.wrapper.getCpuSensors();

    const usage = sensors.usage ?? 0;
    const speedMHz = sensors.speedMHz ?? 0;
    const cpuTemperatureC = sensors.cpuTemperatureC ?? null;

    return {
      usage,
      speedMHz,
      coreUsage: [],
      cpuTemperatureC,
    };
  }
}
