import { execFileSync } from "child_process";
import * as winston from "winston";
import { DiskInfo, GpuInfo } from "../types";
import { CpuInfo, MemoryInfo, OsService } from "./os.service";

const CPU_INFO_COMMAND =
  '$processors = Get-CimInstance Win32_Processor; $coreUsage = @(Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor | Where-Object { $_.Name -ne "_Total" } | Sort-Object { [int]$_.Name } | ForEach-Object { $_.PercentProcessorTime }); [PSCustomObject]@{ Usage = ($processors | Measure-Object LoadPercentage -Average).Average; SpeedMHz = ($processors | Measure-Object CurrentClockSpeed -Average).Average; CoreUsage = $coreUsage } | ConvertTo-Json -Compress';
const MEMORY_INFO_COMMAND =
  '$memory = Get-CimInstance Win32_OperatingSystem; "$($memory.TotalVisibleMemorySize),$($memory.FreePhysicalMemory)"';
const CPU_TEMPERATURE_COMMAND =
  "Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature | Where-Object { $_.InstanceName -match 'CPU|Processor|Package' } | ForEach-Object { [math]::Round($_.CurrentTemperature / 10 - 273.15, 1) } | ConvertTo-Json -Compress";
const DISK_INFO_COMMAND =
  'Get-CimInstance Win32_LogicalDisk -Filter "DriveType = 3" | Select-Object DeviceID, VolumeName, Size, FreeSpace | ConvertTo-Json -Compress';

export class WindowsOsService implements OsService {
  constructor(public readonly logger: winston.Logger) {}

  public getCpuInfo(): CpuInfo {
    try {
      const output = execFileSync("powershell.exe", [
        "-NoProfile",
        "-Command",
        CPU_INFO_COMMAND,
      ], { encoding: "utf-8", timeout: 5000 });
      const parsed = JSON.parse(output.trim()) as {
        Usage: number;
        SpeedMHz: number;
        CoreUsage: number | number[];
      };
      const usage = Number(parsed.Usage);
      const speedMHz = Number(parsed.SpeedMHz);
      if (!Number.isFinite(usage) || !Number.isFinite(speedMHz)) {
        this.logger.warn(`Unexpected cpu info output: ${output}`);
        return { usage: 0, speedMHz: 0, coreUsage: [] };
      }
      const coreUsage = Array.isArray(parsed.CoreUsage)
        ? parsed.CoreUsage
        : [parsed.CoreUsage];
      return {
        usage,
        speedMHz,
        coreUsage: coreUsage
          .map(Number)
          .filter(Number.isFinite)
          .map((value) => Math.max(0, Math.min(100, value))),
      };
    } catch (error) {
      this.logger.warn(`Failed to read cpu info: ${error}`);
      return { usage: 0, speedMHz: 0, coreUsage: [] };
    }
  }

  public getCpuTemperatureC(): number | null {
    try {
      const output = execFileSync("powershell.exe", [
        "-NoProfile",
        "-Command",
        CPU_TEMPERATURE_COMMAND,
      ], { encoding: "utf-8", timeout: 5000 }).trim();
      if (!output) {
        return null;
      }
      const parsed = JSON.parse(output) as number | number[];
      const temperatures = (Array.isArray(parsed) ? parsed : [parsed])
        .map(Number)
        .filter((temperature) =>
          Number.isFinite(temperature) && temperature >= 0 && temperature <= 150
        );
      return temperatures.length > 0 ? Math.max(...temperatures) : null;
    } catch (error) {
      this.logger.warn(`Failed to read CPU temperature: ${error}`);
      return null;
    }
  }

  public getGpuTemperatureC(): number | null {
    try {
      const output = execFileSync("nvidia-smi", [
        "--query-gpu=temperature.gpu",
        "--format=csv,noheader,nounits",
      ], { encoding: "utf-8", timeout: 5000 });
      const readings = output.trim();
      if (!readings) {
        return null;
      }
      const temperatures = readings
        .split(/\r?\n/)
        .map(Number)
        .filter((temperature) =>
          Number.isFinite(temperature) && temperature >= 0 && temperature <= 150
        );
      return temperatures.length > 0 ? Math.max(...temperatures) : null;
    } catch (error) {
      this.logger.debug(`Unable to read GPU temperature: ${error}`);
      return null;
    }
  }

  public getGpus(): GpuInfo[] {
    try {
      const output = execFileSync("nvidia-smi", [
        "--query-gpu=index,name,utilization.gpu,memory.used,memory.total",
        "--format=csv,noheader,nounits",
      ], { encoding: "utf-8", timeout: 5000 });
      return output
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .flatMap((line) => {
          const [id, ...fields] = line.split(",").map((field) => field.trim());
          const memoryTotalMiB = Number(fields.pop());
          const memoryUsedMiB = Number(fields.pop());
          const usage = Number(fields.pop());
          const label = fields.join(", ");
          if (!id || !label) {
            return [];
          }
          const hasMemory =
            Number.isFinite(memoryUsedMiB) &&
            memoryUsedMiB >= 0 &&
            Number.isFinite(memoryTotalMiB) &&
            memoryTotalMiB > 0;
          return {
            id,
            label,
            usage:
              Number.isFinite(usage) && usage >= 0 && usage <= 100
                ? usage
                : null,
            memoryUsedBytes: hasMemory ? memoryUsedMiB * 1024 * 1024 : null,
            memoryTotalBytes: hasMemory ? memoryTotalMiB * 1024 * 1024 : 0,
          };
        });
    } catch (error) {
      this.logger.debug(`Unable to enumerate GPUs: ${error}`);
      return [];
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

  public getDisks(): DiskInfo[] {
    try {
      const output = execFileSync("powershell.exe", [
        "-NoProfile",
        "-Command",
        DISK_INFO_COMMAND,
      ], { encoding: "utf-8", timeout: 5000 });
      const parsed = JSON.parse(output.trim()) as {
        DeviceID: string;
        VolumeName?: string;
        Size: number;
        FreeSpace: number;
      } | Array<{
        DeviceID: string;
        VolumeName?: string;
        Size: number;
        FreeSpace: number;
      }>;
      const entries = Array.isArray(parsed) ? parsed : [parsed];
      return entries.flatMap((entry) => {
        const totalBytes = Number(entry.Size);
        const freeBytes = Number(entry.FreeSpace);
        if (!entry.DeviceID || !Number.isFinite(totalBytes) || totalBytes <= 0 || !Number.isFinite(freeBytes)) {
          return [];
        }
        return [{
          id: entry.DeviceID,
          label: entry.DeviceID,
          usedBytes: Math.max(0, totalBytes - freeBytes),
          totalBytes,
        }];
      });
    } catch (error) {
      this.logger.warn(`Failed to read disk usage: ${error}`);
      return [];
    }
  }
}
