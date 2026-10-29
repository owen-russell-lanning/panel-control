import { execFileSync } from "child_process";
import * as winston from "winston";
import { CpuInfo, MemoryInfo, OsService } from "./os.service";

const CPU_INFO_COMMAND =
  '$processors = Get-CimInstance Win32_Processor; $usage = ($processors | Measure-Object LoadPercentage -Average).Average; $speed = ($processors | Measure-Object CurrentClockSpeed -Average).Average; "$usage,$speed"';
const MEMORY_INFO_COMMAND =
  '$memory = Get-CimInstance Win32_OperatingSystem; "$($memory.TotalVisibleMemorySize),$($memory.FreePhysicalMemory)"';

export class WindowsOsService implements OsService {
  constructor(public readonly logger: winston.Logger) {}

  public getCpuInfo(): CpuInfo {
    try {
      const output = execFileSync("powershell.exe", [
        "-NoProfile",
        "-Command",
        CPU_INFO_COMMAND,
      ], { encoding: "utf-8", timeout: 5000 });
      const [usageText, speedText] = output.trim().split(",");
      const usage = Number(usageText);
      const speedMHz = Number(speedText);
      if (!Number.isFinite(usage) || !Number.isFinite(speedMHz)) {
        this.logger.warn(`Unexpected cpu info output: ${output}`);
        return { usage: 0, speedMHz: 0 };
      }
      return { usage, speedMHz };
    } catch (error) {
      this.logger.warn(`Failed to read cpu info: ${error}`);
      return { usage: 0, speedMHz: 0 };
    }
  }

  public getMemoryInfo(): MemoryInfo {
    try {
      const output = execFileSync("powershell.exe", [
        "-NoProfile",
        "-Command",
        MEMORY_INFO_COMMAND,
      ], { encoding: "utf-8", timeout: 5000 });
      const [totalKbText, freeKbText] = output.trim().split(",");
      const totalKb = Number(totalKbText);
      const freeKb = Number(freeKbText);
      if (!Number.isFinite(totalKb) || !Number.isFinite(freeKb) || totalKb <= 0) {
        this.logger.warn(`Unexpected memory info output: ${output}`);
        return { usedBytes: 0, totalBytes: 0 };
      }
      return {
        usedBytes: Math.max(0, totalKb - freeKb) * 1024,
        totalBytes: totalKb * 1024,
      };
    } catch (error) {
      this.logger.warn(`Failed to read memory info: ${error}`);
      return { usedBytes: 0, totalBytes: 0 };
    }
  }
}
