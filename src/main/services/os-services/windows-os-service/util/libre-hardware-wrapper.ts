
export interface LHMSensor {
  Text?: string;
  Type?: string;
  Value?: string | number;
  RawValue?: string | number;
  Children?: LHMSensor[];
}

export interface CpuCoreReading {
  core: number;
  usage: number;
}

export interface CpuSensorReadings {
  usage: number | null;
  speedMHz: number | null;
  cpuTemperatureC: number | null;
  coreUsage: CpuCoreReading[];
}

export interface GpuSensorReadings {
  name: string;
  usage: number | null;
  coreClockMHz: number | null;
  temperatureC: number | null;
  hotspotTemperatureC: number | null;
  memoryTemperatureC: number | null;
  memoryUsedMB: number | null;
  memoryTotalMB: number | null;
  memoryUsagePercent: number | null;
}

export class LibreHardwareWrapper {
  private readonly url: string;

  private cpuCache: CpuSensorReadings | null = null;
  private gpuCache: GpuSensorReadings[] = [];

  constructor(url: string = "http://127.0.0.1:8085/data.json") {
    this.url = url;
  }

  public async updateData(): Promise<void> {
    const response = await fetch(this.url);

    if (!response.ok) {
      throw new Error(
        `LibreHardwareMonitor returned ${response.status}`
      );
    }

    const data: LHMSensor = await response.json();

    this.cpuCache = this.parseCpuSensors(data);
    this.gpuCache = this.parseGpuSensors(data);
  }

  public getCpuSensors(): CpuSensorReadings {
    return (
      this.cpuCache ?? {
        usage: null,
        speedMHz: null,
        cpuTemperatureC: null,
        coreUsage: [],
      }
    );
  }

  public getGpuSensors(): GpuSensorReadings[] {
    return this.gpuCache;
  }

  private getValue(sensor?: LHMSensor): number | null {
    const value = sensor?.RawValue ?? sensor?.Value;

    if (value === undefined || value === null) {
      return null;
    }

    const parsed = parseFloat(String(value));

    return Number.isFinite(parsed) ? parsed : null;
  }

  private findSensor(
    sensors: LHMSensor[],
    type: string,
    name: string
  ): LHMSensor | undefined {
    return sensors.find(
      sensor =>
        sensor.Type === type &&
        sensor.Text?.toLowerCase() === name.toLowerCase()
    );
  }

  private collectSensors(node: LHMSensor): LHMSensor[] {
    const sensors: LHMSensor[] = [];

    function traverse(current: LHMSensor) {
      if (current.Type) {
        sensors.push(current);
      }

      current.Children?.forEach(traverse);
    }

    traverse(node);

    return sensors;
  }

  private parseCpuSensors(data: LHMSensor): CpuSensorReadings {
    const sensors = this.collectSensors(data);

    // Average CPU core clock speeds.
    const coreClocks = sensors
      .filter(
        sensor =>
          sensor.Type === "Clock" &&
          /^Core #\d+$/i.test(sensor.Text ?? "")
      )
      .map(sensor => this.getValue(sensor))
      .filter((value): value is number => value !== null);

    const averageClockMHz =
      coreClocks.length > 0
        ? coreClocks.reduce((total, clock) => total + clock, 0) /
          coreClocks.length
        : null;

    // Individual CPU core usage.
    const coreUsage: CpuCoreReading[] = sensors
      .filter(
        sensor =>
          sensor.Type === "Load" &&
          /^CPU Core #\d+$/i.test(sensor.Text ?? "")
      )
      .map(sensor => {
        const match = /^CPU Core #(\d+)$/i.exec(sensor.Text ?? "");

        return {
          core: match ? parseInt(match[1], 10) : -1,
          usage: this.getValue(sensor),
        };
      })
      .filter(
        (entry): entry is CpuCoreReading =>
          entry.core !== -1 && entry.usage !== null
      )
      .sort((a, b) => a.core - b.core);

    return {
      usage: this.getValue(
        this.findSensor(sensors, "Load", "CPU Total")
      ),

      speedMHz: averageClockMHz,

      cpuTemperatureC: this.getValue(
        this.findSensor(
          sensors,
          "Temperature",
          "Core (Tctl/Tdie)"
        )
      ),

      coreUsage,
    };
  }

  private parseGpuSensors(data: LHMSensor): GpuSensorReadings[] {
    const gpuReadings: GpuSensorReadings[] = [];

    const gpuNodes: LHMSensor[] = [];

    function findGpuNodes(node: LHMSensor) {
      const text = node.Text?.toLowerCase() ?? "";

      const isGpu =
        text.includes("radeon") ||
        text.includes("geforce") ||
        text.includes("nvidia") ||
        (text.includes("intel") && text.includes("graphics"));

      if (isGpu && node.Children?.length) {
        gpuNodes.push(node);
        return;
      }

      node.Children?.forEach(findGpuNodes);
    }

    findGpuNodes(data);

    for (const gpu of gpuNodes) {
      const sensors = this.collectSensors(gpu);

      const memoryUsedMB = this.getValue(
        this.findSensor(sensors, "SmallData", "GPU Memory Used")
      );

      const memoryTotalMB = this.getValue(
        this.findSensor(sensors, "SmallData", "GPU Memory Total")
      );

      gpuReadings.push({
        name: gpu.Text ?? "Unknown GPU",

        usage: this.getValue(
          this.findSensor(sensors, "Load", "GPU Core")
        ),

        coreClockMHz: this.getValue(
          this.findSensor(sensors, "Clock", "GPU Core")
        ),

        temperatureC: this.getValue(
          this.findSensor(sensors, "Temperature", "GPU Core")
        ),

        hotspotTemperatureC: this.getValue(
          this.findSensor(sensors, "Temperature", "GPU Hot Spot")
        ),

        memoryTemperatureC: this.getValue(
          this.findSensor(sensors, "Temperature", "GPU Memory")
        ),

        memoryUsedMB,
        memoryTotalMB,

        memoryUsagePercent:
          memoryUsedMB !== null &&
          memoryTotalMB !== null &&
          memoryTotalMB > 0
            ? (memoryUsedMB / memoryTotalMB) * 100
            : null,
      });
    }

    return gpuReadings;
  }
}
