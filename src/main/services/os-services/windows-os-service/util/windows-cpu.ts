import type { CpuInfo, CpuTimes } from "../../../../../shared/types/cpu-info";
import { Cpu } from "../../util/cpu";
import * as winston from "winston";
import { createChildLogger } from "../../../../../shared/utils/logger.util";
import { promisifyExecFile } from "../../../../../shared/utils/process.util";

const runPowerShell = async (command: string): Promise<string> => {
  const { stdout } = await promisifyExecFile("powershell.exe", [
    "-NoProfile",
    "-Command",
    command,
  ]);
  return stdout;
};

export class WindowsCpu extends Cpu {
  constructor(logger: winston.Logger) {
    const childLogger = createChildLogger(logger, WindowsCpu);

    const readCpuUsagePercent = async (): Promise<number> => {
      try {
        const stdout = await runPowerShell(
          "(Get-CimInstance -ClassName Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average"
        );
        const value = parseFloat(stdout.trim());
        if (Number.isFinite(value)) {
          const usage = Math.max(0, Math.min(100, value));
          childLogger.debug("CPU usage read", { usagePercent: usage });
          return usage;
        }
        childLogger.debug("No valid CPU usage value from Get-CimInstance", { stdout });
        return 0;
      } catch (error) {
        childLogger.warn("Failed to read CPU usage via Get-CimInstance", {
          error,
        });
        return 0;
      }
    };

    const readCpuSpeedMHz = async (): Promise<number> => {
      try {
        const stdout = await runPowerShell(
          "(Get-CimInstance Win32_Processor).CurrentClockSpeed"
        );
        const values = stdout
          .trim()
          .split(/\r?\n/)
          .filter(Boolean)
          .map((v) => parseInt(v.trim(), 10))
          .filter((v): v is number => Number.isFinite(v) && v > 0);

        if (values.length === 0) {
          childLogger.debug("No valid CPU speed values from Get-CimInstance", { stdout });
          return 0;
        }
        const speed = Math.max(...values);
        childLogger.debug("CPU speed read", { speedMhz: speed });
        return speed;
      } catch (error) {
        childLogger.warn("Failed to read CPU speed via Get-CimInstance", {
          error,
        });
        return 0;
      }
    };

    const readCpuTemperatureC = async (): Promise<number | null> => {
      try {
        const { stdout } = await promisifyExecFile("wmic", [
          "/namespace:\\\\root\\wmi",
          "path",
          "MSAcpi_ThermalZoneTemperature",
          "get",
          "CurrentTemperature",
          "/format:csv",
        ]);

        const lines = stdout.trim().split("\n");
        const temperatures: number[] = [];
        for (let i = 1; i < lines.length; i++) {
          const temp = parseInt(lines[i].split(",")[1]?.trim() ?? "0", 10);
          if (Number.isFinite(temp) && temp > 0) {
            temperatures.push((temp / 10) - 273.15);
          }
        }
        if (temperatures.length > 0) {
          const result = Math.round(Math.max(...temperatures) * 10) / 10;
          childLogger.debug("CPU temperature read via WMI", { resultC: result, instanceCount: temperatures.length });
          return result;
        }
      } catch {
        // wmic not available, fall through to PowerShell
      }

      try {
        const stdout = await runPowerShell(
          "Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature | Select-Object CurrentTemperature | ConvertTo-Json -Compress"
        );
        const zones = JSON.parse(stdout) as Array<{
          CurrentTemperature?: number;
        }>;
        const list = Array.isArray(zones) ? zones : [zones];

        const temperatures: number[] = [];
        for (const zone of list) {
          const temp = zone.CurrentTemperature ?? 0;
          if (Number.isFinite(temp) && temp > 0) {
            temperatures.push((temp / 10) - 273.15);
          }
        }

        if (temperatures.length === 0) {
          childLogger.debug("No valid CPU temperature readings from PowerShell");
          return null;
        }
        const result = Math.round(Math.max(...temperatures) * 10) / 10;
        childLogger.debug("CPU temperature read via PowerShell", { resultC: result, instanceCount: temperatures.length });
        return result;
      } catch (error) {
        childLogger.warn("Failed to read CPU temperature via PowerShell", {
          error,
        });
        return null;
      }
    };

    super({
      readCpuTimes: async (): Promise<Map<string, CpuTimes>> => new Map(),
      readCpuSpeedMHz: readCpuSpeedMHz,
      readCpuTemperatureC: readCpuTemperatureC,
    });

    this.getCpuInfo = async (): Promise<CpuInfo> => {
      const [usagePct, temperatureC, speedMHz] = await Promise.all([
        readCpuUsagePercent(),
        readCpuTemperatureC(),
        readCpuSpeedMHz(),
      ]);

      childLogger.debug("getCpuInfo result", {
        usagePercent: usagePct,
        speedMhz: speedMHz,
        cpuTemperatureC: temperatureC,
      });

      return {
        usage: usagePct,
        speedMHz,
        coreUsage: [],
        cpuTemperatureC: temperatureC,
      };
    };
  }
}
