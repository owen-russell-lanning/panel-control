import { app } from "electron";

export class WindowsThisApp {
  public async getProcessMemoryBytes(): Promise<number> {
    let memoryBytes = 0;
    try {
      for (const processMetric of app.getAppMetrics()) {
        memoryBytes += processMetric.memory.workingSetSize * 1024;
      }
    } catch {
      return 0;
    }
    return memoryBytes;
  }
}