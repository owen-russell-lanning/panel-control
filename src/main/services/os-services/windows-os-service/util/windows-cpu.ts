import type { CpuInfo } from "../../../../../shared/types/cpu-info";
import * as winston from "winston";
import { createChildLogger } from "../../../../../shared/utils/logger.util";

export class WindowsCpu {
  private readonly logger: winston.Logger;

  constructor(logger: winston.Logger) {
    this.logger = createChildLogger(logger, WindowsCpu);
  }

  public async getCpuInfo(): Promise<CpuInfo> {
    const sensors = await this.getCpuSensors();

    const usage = sensors.usage ?? 0;
    const speedMHz = sensors.speedMHz ?? 0;
    const cpuTemperatureC = sensors.cpuTemperatureC ?? null;


    return {
      usage,
      speedMHz,
      coreUsage: [],
      cpuTemperatureC,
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

  function traverse(node: LHMSensor) {
    if (node.Type) {
      sensors.push(node);
    }

    node.Children?.forEach(traverse);
  }

  traverse(data);

  function getValue(sensor?: LHMSensor): number | null {
    const value = sensor?.RawValue ?? sensor?.Value;

    if (value === undefined || value === null) {
      return null;
    }

    const parsed = parseFloat(String(value));
    return Number.isFinite(parsed) ? parsed : null;
  }

  function findSensor(type: string, name: string) {
    return sensors.find(
      sensor =>
        sensor.Type === type &&
        sensor.Text?.toLowerCase() === name.toLowerCase()
    );
  }

  // Find individual CPU core clock speeds
  const coreClocks = sensors
    .filter(sensor =>
      sensor.Type === "Clock" &&
      /^Core #\d+$/i.test(sensor.Text ?? "")
    )
    .map(sensor => getValue(sensor))
    .filter((value): value is number => value !== null);

  const averageClockMHz = coreClocks.length > 0
    ? coreClocks.reduce((total, clock) => total + clock, 0) / coreClocks.length
    : null;

  return {
    usage: getValue(findSensor("Load", "CPU Total")),
    speedMHz: averageClockMHz,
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
