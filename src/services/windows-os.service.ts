import { execFileSync } from "child_process";
import * as winston from "winston";
import { OsService } from "./os.service";

const CPU_USAGE_COMMAND =
  "(Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average";

export class WindowsOsService implements OsService {
  constructor(public readonly logger: winston.Logger) {}

  public getCpuUsage(): number {
    try {
      const output = execFileSync("powershell.exe", [
        "-NoProfile",
        "-Command",
        CPU_USAGE_COMMAND,
      ], { encoding: "utf-8", timeout: 5000 });
      const usage = Number(output.trim());
      if (Number.isNaN(usage)) {
        this.logger.warn(`Unexpected cpu usage output: ${output}`);
        return 0;
      }
      return usage;
    } catch (error) {
      this.logger.warn(`Failed to read cpu usage: ${error}`);
      return 0;
    }
  }
}
