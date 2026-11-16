import type { MemoryInfo } from "../../../../../shared/types/memory-info";
import * as fs from "node:fs/promises";

const MEMINFO_PATH = "/proc/meminfo";

export class ArchMemory {
  public async getMemoryInfo(): Promise<MemoryInfo> {
    let contents: string;
    try {
      contents = await fs.readFile(MEMINFO_PATH, "utf8");
    } catch {
      return { usedBytes: 0, totalBytes: 0 };
    }

    const totalKb = this.readMemInfoValue(contents, "MemTotal");
    const availableKb = this.readMemInfoValue(contents, "MemAvailable");

    if (totalKb === undefined || totalKb === 0 || availableKb === undefined) {
      return { usedBytes: 0, totalBytes: 0 };
    }

    return {
      usedBytes: (totalKb - availableKb) * 1024,
      totalBytes: totalKb * 1024,
    };
  }

  private readMemInfoValue(contents: string, key: string): number | undefined {
    const line = contents
      .split("\n")
      .find((line) => line.startsWith(`${key}:`));
    if (!line) return undefined;
    const match = line.match(/:\s*(\d+)/);
    if (!match) return undefined;
    return Number(match[1]);
  }
}
