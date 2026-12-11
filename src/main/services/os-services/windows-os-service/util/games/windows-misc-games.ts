import type { FullscreenApp } from "../../../../../../shared/types/fullscreen-app";
import * as winston from "winston";
import { promisifyExecFile } from "../../../../../../shared/utils/process.util";
import { MISC_GAME_TARGETS, type MiscGameTarget } from "../../../../../../shared/util/games/misc-game-targets";

export class WindowsMiscGames {
  private readonly logger: winston.Logger;

  public constructor(logger?: winston.Logger) {
    this.logger = logger ?? winston.createLogger();
  }

  public getMiscGameNames(): string[] {
    return MISC_GAME_TARGETS.map((target) => target.name);
  }

  public async getRunningGame(): Promise<FullscreenApp | null> {
    // Use PowerShell to get all running processes with their command lines
    const script = (
      "Get-CimInstance Win32_Process | ForEach-Object {" +
      "  [PSCustomObject]@{" +
      "    ProcessId = $_.ProcessId" +
      "    Name = $_.Name" +
      "    ExecutablePath = $_.ExecutablePath" +
      "    CommandLine = $_.CommandLine" +
      "  }" +
      "} | ConvertTo-Json -Compress"
    );
    try {
      const { stdout } = await promisifyExecFile("powershell.exe", [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        script,
      ]);
      const processes = JSON.parse(stdout) as Array<{
        ProcessId: number;
        Name: string;
        ExecutablePath: string;
        CommandLine: string;
      }>;

      for (const process of processes) {
        const processName = (process.Name || "").toLowerCase();
        const cmdline = (process.CommandLine || "").toLowerCase();

        // Check if this process matches any target's process names
        for (const target of MISC_GAME_TARGETS) {
          const processNameMatch = target.processNames.some((name) =>
            processName.includes(name.toLowerCase())
          );
          if (!processNameMatch) continue;

          // Check cmdline keywords
          const cmdlineMatch = target.cmdlineKeywords.some((keyword) =>
            cmdline.includes(keyword.toLowerCase())
          );
          if (!cmdlineMatch) continue;

          // Found a matching misc game
          return {
            processId: process.ProcessId,
            processName: process.Name,
            executablePath: process.ExecutablePath || "",
            windowTitle: target.name,
            steamAppId: undefined,
            nickname: target.name,
            launchOptionsFile: target.launchOptionsFile
              ? undefined // TODO: expand home if needed
              : undefined,
          };
        }
      }
    } catch {
      // PowerShell failed
    }

    return null;
  }

  public async setGameMonitoringEnabled(
    gameName: string,
    enabled: boolean
  ): Promise<void> {
    // No-op: settings are updated by the IPC handler
    this.logger.debug(
      `setGameMonitoringEnabled: ${gameName} => ${enabled}`
    );
  }
}