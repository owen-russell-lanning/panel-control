import type { FullscreenApp } from "../../../../../../shared/types/fullscreen-app";
import * as fs from "node:fs/promises";

interface MiscGameTarget {
  name: string;
  processNames: string[];
  cmdlineKeywords: string[];
}

const MISC_GAME_TARGETS: MiscGameTarget[] = [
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
  },
];

export class ArchMiscGames {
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
        };
      }
    }

    return null;
  }
}