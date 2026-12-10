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
      return (await this.getCpuSensors())?.cpuTemperatureC ?? null;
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

  private async getCpuSensors() {
    const response = await fetch("http://127.0.0.1:8085/data.json");

    if (!response.ok) {
      throw new Error(
        `LibreHardwareMonitor returned ${response.status}`
      );
    }

    const data: LHMSensor = await response.json();
    const sensors: LHMSensor[] = [];

    // Recursively collect all sensors
    function traverse(node: LHMSensor) {
      if (node.Type) {
        sensors.push(node);
      }

      node.Children?.forEach(traverse);
    }

    traverse(data);

    // Find a sensor by type and name
    function findSensor(type: string, name: string) {
      return sensors.find(
        sensor =>
          sensor.Type === type &&
          sensor.Text?.toLowerCase() === name.toLowerCase()
      );
    }

    // Convert sensor values to numbers
    function getValue(sensor?: LHMSensor): number | null {
      const value = sensor?.RawValue ?? sensor?.Value;

      if (value === undefined || value === null) {
        return null;
      }

      const parsed = parseFloat(String(value));

      return Number.isFinite(parsed) ? parsed : null;
    }

    return {
      usage: getValue(findSensor("Load", "CPU Total")),
      speedMHz: getValue(findSensor("Clock", "Bus Speed")),
      cpuTemperatureC: getValue(
        findSensor("Temperature", "Core (Tctl/Tdie)")
      ),
    };
  }
}

interface LHMSensor {
  Text?: string;
  Type?: string;
  Value?: string | number;
  RawValue?: string | number;
  Children?: LHMSensor[];
}
