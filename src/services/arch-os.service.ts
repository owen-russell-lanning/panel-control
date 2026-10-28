import * as fs from "fs";
import * as winston from "winston";
import { OsService } from "./os.service";

interface CpuTimes {
  idle: number;
  total: number;
}

export class ArchOsService implements OsService {
  private previousTimes: CpuTimes;

  constructor(public readonly logger: winston.Logger) {
    this.previousTimes = ArchOsService.readCpuTimes();
  }

  public getCpuUsage(): number {
    const currentTimes = ArchOsService.readCpuTimes();
    const totalDelta = currentTimes.total - this.previousTimes.total;
    const idleDelta = currentTimes.idle - this.previousTimes.idle;
    this.previousTimes = currentTimes;

    if (totalDelta <= 0) {
      return 0;
    }
    return 100 * (1 - idleDelta / totalDelta);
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
