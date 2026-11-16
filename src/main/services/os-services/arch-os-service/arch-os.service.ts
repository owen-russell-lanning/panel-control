import type { CpuInfo } from "../../../../shared/types/cpu-info";
import type { GpuInfo } from "../../../../shared/types/gpu-info";
import * as fs from "node:fs/promises";
import * as winston from "winston";
import { ArchCpu } from "./util/arch-cpu";
import { ArchGpu } from "./util/arch-gpu";

export class ArchOsService {
  public readonly logger: winston.Logger;
  private readonly cpu: ArchCpu;
  private readonly gpu: ArchGpu;

  public constructor(logger?: winston.Logger) {
    this.logger = logger ?? winston.createLogger();
    this.cpu = new ArchCpu();
    this.gpu = new ArchGpu();
  }

  public async getCpuInfo(): Promise<CpuInfo> {
    return this.cpu.getCpuInfo();
  }

  public async getGpus(): Promise<GpuInfo[]> {
    return this.gpu.getGpus();
  }

  public async getHostname(): Promise<string | undefined> {
    try {
      return (
        (await fs.readFile("/proc/sys/kernel/hostname", "utf8")).trim() ||
        undefined
      );
    } catch {
      return undefined;
    }
  }
}
