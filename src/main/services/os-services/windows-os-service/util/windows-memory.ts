import type { MemoryInfo } from "../../../../../shared/types/memory-info";
import { promisifyExecFile } from "../../../../../shared/utils/process.util";

export class WindowsMemory {
  public async getMemoryInfo(): Promise<MemoryInfo> {
    try {
      const { stdout } = await promisifyExecFile("wmic", [
        "OS",
        "get",
        "TotalVisibleMemorySize,FreePhysicalMemory",
        "/format:csv",
      ]);

      const lines = stdout.trim().split("\n");
      if (lines.length < 2) {
        return { usedBytes: 0, totalBytes: 0 };
      }

      const values = lines[1].split(",");
      const totalKb = parseInt(values[2]?.trim() ?? "0", 10);
      const freeKb = parseInt(values[1]?.trim() ?? "0", 10);

      if (totalKb === 0 || freeKb === 0) {
        return { usedBytes: 0, totalBytes: 0 };
      }

      return {
        usedBytes: (totalKb - freeKb) * 1024,
        totalBytes: totalKb * 1024,
      };
    } catch {
      return { usedBytes: 0, totalBytes: 0 };
    }
  }
}