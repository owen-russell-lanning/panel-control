import type { CpuInfo } from "../../../types/cpu-info";
import * as fs from "node:fs/promises";
import * as winston from "winston";
import { ArchCpu } from "./util/arch-cpu";

export class ArchOsService {
  public readonly logger: winston.Logger;
  private readonly cpu: ArchCpu;

  public constructor(logger?: winston.Logger) {
    this.logger = logger ?? winston.createLogger();
    this.cpu = new ArchCpu();
  }

  public async getCpuInfo(): Promise<CpuInfo> {
    return this.cpu.getCpuInfo();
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
