import { BrowserWindow } from "electron";
import * as winston from "winston";
import { SystemMetrics } from "../types";
import { OsService } from "./os.service";

export class SystemMetricsService {
  constructor(
    private readonly osService: OsService,
    public readonly logger: winston.Logger
  ) {}

  public collect(): SystemMetrics {
    const cpuUsage = this.osService.getCpuUsage();
    return { cpuUsage: Math.round(cpuUsage * 10) / 10 };
  }

  public broadcast(): void {
    const metrics = this.collect();
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send("system:metrics", metrics);
    }
  }
}
