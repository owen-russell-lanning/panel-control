import type { MemoryInfo } from "../../../../../shared/types/memory-info";
import { LibreHardwareWrapper } from "./libre-hardware-wrapper";

export class WindowsMemory {
  private readonly wrapper: LibreHardwareWrapper;

  constructor(wrapper: LibreHardwareWrapper) {
    this.wrapper = wrapper;
  }

  public async getMemoryInfo(): Promise<MemoryInfo> {
    try {
      const sensors = this.wrapper.getMemorySensors();

      const usedMB = sensors.usedMB ?? 0;
      const totalMB = sensors.totalMB ?? 0;

      if (totalMB === 0) {
        return { usedBytes: 0, totalBytes: 0 };
      }

      return {
        usedBytes: usedMB * 1024,
        totalBytes: totalMB * 1024,
      };
    } catch {
      return { usedBytes: 0, totalBytes: 0 };
    }
  }
}