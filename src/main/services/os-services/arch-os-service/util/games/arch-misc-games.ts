import type { FullscreenApp } from "../../../../../../shared/types/fullscreen-app";
import * as fs from "node:fs/promises";
import * as path from "path";
import * as winston from "winston";

interface MiscGameTarget {
  name: string;
  processNames: string[];
  cmdlineKeywords: string[];
  launchOptionsFile?: string;
}

export const MISC_GAME_TARGETS: MiscGameTarget[] = [
  {
    name: "Minecraft",
    processNames: ["java"],
    cmdlineKeywords: [
      "minecraft",
      "forge",
      "neoforge",
      "fabric-loader",
      "quilt",
    ],
    launchOptionsFile: "${HOME}/.minecraft/options.txt",
  },
  {
    name: "Minecraft (CurseForge)",
    processNames: ["java"],
    cmdlineKeywords: [
      "curseforge",
      ".curseclient",
      "curse",
    ],
    launchOptionsFile: "${HOME}/.curseforge/settings.json",
  },
];

function expandHome(value: string): string {
  return value
    .replace(/^~(?=$|[\\/])/, process.env.HOME ?? "/home")
    .replace(/\$HOME(?=$|[\\/])/, process.env.HOME ?? "/home");
}

export class ArchMiscGames {
  private readonly logger: winston.Logger;

  public constructor(logger?: winston.Logger) {
    this.logger = logger ?? winston.createLogger();
  }

  public getMiscGameNames(): string[] {
    return MISC_GAME_TARGETS.map((target) => target.name);
  }

  public async getRunningGame(): Promise<FullscreenApp | null> {
    let entries: string[];
    try {
      entries = await fs.readdir("/proc");
    } catch {
      return null;
    }

    for (const entry of entries) {
      const pid = Number(entry);
      if (!Number.isFinite(pid) || pid <= 0) continue;

      const processPath = `/proc/${pid}`;
      let executablePath: string;
      try {
        executablePath = await fs.readlink(`${processPath}/exe`);
      } catch {
        continue;
      }
      const executablePathWithoutDeleted = executablePath.replace(
        / \(deleted\)$/,
        ""
      );

      const processName = executablePathWithoutDeleted.split("/").pop() ?? "";
      const normalizedProcessName = processName.toLowerCase();

      let cmdline: string;
      try {
        cmdline = (await fs.readFile(`${processPath}/cmdline`)).toString("utf8");
      } catch {
        continue;
      }

      for (const target of MISC_GAME_TARGETS) {
        const processMatch = target.processNames.some((name) =>
          normalizedProcessName.includes(name)
        );
        if (!processMatch) {
          continue;
        }

        const cmdlineMatch = target.cmdlineKeywords.some((keyword) =>
          cmdline.toLowerCase().includes(keyword.toLowerCase())
        );
        if (!cmdlineMatch) {
          continue;
        }

        return {
          processId: pid,
          processName,
          executablePath: executablePathWithoutDeleted,
          windowTitle: target.name,
          steamAppId: undefined,
          nickname: target.name,
          launchOptionsFile: target.launchOptionsFile
            ? expandHome(target.launchOptionsFile)
            : undefined,
        };
      }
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