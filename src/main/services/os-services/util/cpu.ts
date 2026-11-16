import type { CpuInfo, CpuTimes } from "../../../../shared/types/cpu-info";

interface CpuReaders {
  readCpuTimes(): Promise<Map<string, CpuTimes>>;
  readCpuSpeedMHz(): Promise<number>;
  readCpuTemperatureC(): Promise<number | null>;
}

export class Cpu {
  private previousCpuTimes: Map<string, CpuTimes> = new Map();

  constructor(private readonly readers: CpuReaders) { }

  public async getCpuInfo(): Promise<CpuInfo> {
    const [current, cpuTemperatureC] = await Promise.all([
      this.readers.readCpuTimes(),
      this.readers.readCpuTemperatureC(),
    ]);

    const usage = this.calculateCpuUsage(
      this.previousCpuTimes.get("cpu"),
      current.get("cpu")
    );
    const coreUsage = this.calculateCoreUsages(current);
    this.previousCpuTimes = current;

    const speedMHz = await this.readers.readCpuSpeedMHz();

    return { usage, speedMHz, coreUsage, cpuTemperatureC };
  }

  private calculateCoreUsages(current: Map<string, CpuTimes>): number[] {
    const coreTimes = [...current.entries()].filter(([name]) => {
      const suffix = name.slice("cpu".length);
      return suffix.length > 0 && /^\d+$/.test(suffix);
    });
    coreTimes.sort(([left], [right]) =>
      Number(left.slice("cpu".length)) - Number(right.slice("cpu".length))
    );
    return coreTimes.map(([name, times]) =>
      this.calculateCpuUsage(this.previousCpuTimes.get(name), times)
    );
  }
  private calculateCpuUsage(
    previous: CpuTimes | undefined,
    current: CpuTimes | undefined
  ): number {
    if (!previous || !current) return 0;
    const totalDelta = current.total - previous.total;
    if (totalDelta <= 0) return 0;
    const idleDelta = current.idle - previous.idle;
    let usage = 100 * (1 - idleDelta / totalDelta);
    return Math.max(0, Math.min(100, usage));
  }

}
