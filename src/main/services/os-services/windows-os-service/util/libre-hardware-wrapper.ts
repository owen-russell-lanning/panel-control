export interface LHMSensor {
  Text?: string;
  Type?: string;
  Value?: string | number;
  RawValue?: string | number;
  Children?: LHMSensor[];
}

export interface CpuSensorReadings {
  usage: number | null;
  speedMHz: number | null;
  cpuTemperatureC: number | null;
}

export class LibreHardwareWrapper {
  private readonly url: string;
  private cache: CpuSensorReadings | null = null;

  constructor(url: string = "http://127.0.0.1:8085/data.json") {
    this.url = url;
  }

  public async updateData(): Promise<void> {
    const response = await fetch(this.url);

    if (!response.ok) {
      throw new Error(`LibreHardwareMonitor returned ${response.status}`);
    }

    const data: LHMSensor = await response.json();
    this.cache = this.parseSensors(data);
  }

  public getCpuSensors(): CpuSensorReadings {
    return (
      this.cache ?? {
        usage: null,
        speedMHz: null,
        cpuTemperatureC: null,
      }
    );
  }

  private parseSensors(data: LHMSensor): CpuSensorReadings {
    const sensors: LHMSensor[] = [];

    function traverse(node: LHMSensor) {
      if (node.Type) {
        sensors.push(node);
      }

      node.Children?.forEach(traverse);
    }

    traverse(data);

    function findSensor(type: string, name: string) {
      return sensors.find(
        sensor =>
          sensor.Type === type &&
          sensor.Text?.toLowerCase() === name.toLowerCase()
      );
    }

    function getValue(sensor?: LHMSensor): number | null {
      const value = sensor?.RawValue ?? sensor?.Value;

      if (value === undefined || value === null) {
        return null;
      }

      const parsed = parseFloat(String(value));

      return Number.isFinite(parsed) ? parsed : null;
    }

    const coreClocks = sensors
      .filter(
        sensor =>
          sensor.Type === "Clock" &&
          /^Core #\d+$/i.test(sensor.Text ?? "")
      )
      .map(sensor => getValue(sensor))
      .filter((value): value is number => value !== null);

    const averageClockMHz =
      coreClocks.length > 0
        ? coreClocks.reduce((total, clock) => total + clock, 0) /
          coreClocks.length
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
