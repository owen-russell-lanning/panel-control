import * as fs from "fs";
import * as winston from "winston";
import { CpuInfo, MemoryInfo, OsService } from "./os.service";

interface CpuTimes {
  idle: number;
  total: number;
}

export class ArchOsService implements OsService {
  private previousTimes: CpuTimes;

  constructor(public readonly logger: winston.Logger) {
    this.previousTimes = ArchOsService.readCpuTimes();
  }

  public getCpuInfo(): CpuInfo {
    const currentTimes = ArchOsService.readCpuTimes();
    const totalDelta = currentTimes.total - this.previousTimes.total;
    const idleDelta = currentTimes.idle - this.previousTimes.idle;
    this.previousTimes = currentTimes;

    const cpuInfo = fs.readFileSync("/proc/cpuinfo", "utf-8");
    const speeds = [...cpuInfo.matchAll(/^cpu MHz\s*:\s*([\d.]+)/gm)]
      .map((match) => Number(match[1]))
      .filter(Number.isFinite);
    return {
      usage:
        totalDelta > 0 ? 100 * (1 - idleDelta / totalDelta) : 0,
      speedMHz:
        speeds.length > 0
          ? speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length
          : 0,
    };
  }

  public getMemoryInfo(): MemoryInfo {
    const memoryInfo = fs.readFileSync("/proc/meminfo", "utf-8");
    const totalKb = Number(memoryInfo.match(/^MemTotal:\s+(\d+)/m)?.[1]);
    const availableKb = Number(memoryInfo.match(/^MemAvailable:\s+(\d+)/m)?.[1]);
    if (totalKb <= 0 || !Number.isFinite(availableKb)) {
      return { usedBytes: 0, totalBytes: 0 };
    }
    return {
      usedBytes: Math.max(0, totalKb - availableKb) * 1024,
      totalBytes: totalKb * 1024,
    };
  }

  private static readCpuTimes(): CpuTimes {
    const line = fs.readFileSync("/proc/stat", "utf-8").split("\n", 1)[0];
    const values = line
      .split(/\s+/)
      .slice(1)
      .map((value) => Number(value));
    const idle = values[3] + values[4];
    const total = values.reduce((sum, value) => sum + value, 0);
    return { idle, total };
  }
}
