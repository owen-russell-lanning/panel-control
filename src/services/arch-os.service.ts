import * as fs from "fs";
import * as winston from "winston";
import { CpuInfo, MemoryInfo, OsService } from "./os.service";

interface CpuTimes {
  idle: number;
  total: number;
}

function calculateUsage(previous: CpuTimes | undefined, current: CpuTimes | undefined): number {
  if (!previous || !current) {
    return 0;
  }
  const totalDelta = current.total - previous.total;
  if (totalDelta <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, 100 * (1 - (current.idle - previous.idle) / totalDelta)));
}

export class ArchOsService implements OsService {
  private previousTimes: Map<string, CpuTimes>;

  constructor(public readonly logger: winston.Logger) {
    this.previousTimes = ArchOsService.readCpuTimes();
  }

  public getCpuInfo(): CpuInfo {
    const currentTimes = ArchOsService.readCpuTimes();
    const usage = calculateUsage(
      this.previousTimes.get("cpu"),
      currentTimes.get("cpu")
    );
    const coreUsage = [...currentTimes.entries()]
      .filter(([name]) => /^cpu\d+$/.test(name))
      .sort(([left], [right]) => Number(left.slice(3)) - Number(right.slice(3)))
      .map(([name, times]) =>
        calculateUsage(this.previousTimes.get(name), times)
      );
    this.previousTimes = currentTimes;

    const processorInfo = fs.readFileSync("/proc/cpuinfo", "utf-8");
    const speeds = [...processorInfo.matchAll(/^cpu MHz\s*:\s*([\d.]+)/gm)]
      .map((match) => Number(match[1]))
      .filter(Number.isFinite);
    return {
      usage,
      speedMHz:
        speeds.length > 0
          ? speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length
          : 0,
      coreUsage,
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

  private static readCpuTimes(): Map<string, CpuTimes> {
    const cpuTimes = new Map<string, CpuTimes>();
    const lines = fs.readFileSync("/proc/stat", "utf-8").split("\n");
    for (const line of lines) {
      const match = line.match(/^(cpu\d*)\s+(.+)$/);
      if (!match) {
        continue;
      }
      const values = match[2].trim().split(/\s+/).map(Number);
      cpuTimes.set(match[1], {
        idle: values[3] + (values[4] ?? 0),
        total: values.reduce((sum, value) => sum + value, 0),
      });
    }
    return cpuTimes;
  }
}
