import type { DiskInfo } from "../../../../../shared/types/disk-info";
import { access, readdir } from "node:fs/promises";
import { constants } from "node:fs";
import { promisifyExecFile } from "../../../../../shared/utils/process.util";

interface LogicalDisk {
  DeviceID: string;
  VolumeName: string | null;
  Size: number | null;
  FreeSpace: number | null;
  FileSystem: string | null;
  DriveType: number | null;
}

const runPowerShell = async (command: string): Promise<string> => {
  const { stdout } = await promisifyExecFile("powershell.exe", [
    "-NoProfile",
    "-Command",
    command,
  ]);
  return stdout;
};

export class WindowsDisks {
  private identifiedDiskIds: string[] = [];

  public async identifyDisks(): Promise<string[]> {
    const driveLetters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

    const results = await Promise.all(
      driveLetters.map(async letter => {
        const root = `${letter}:\\`;

        try {
          await access(root, constants.R_OK);
          await readdir(root);
          return `${letter}:`;
        } catch {
          return null;
        }
      })
    );

    this.identifiedDiskIds = results.filter(
      (id): id is string => id !== null
    );

    return this.identifiedDiskIds;
  }

  public async getDisks(): Promise<DiskInfo[]> {
    const stdout = await runPowerShell(
      "Get-CimInstance -ClassName Win32_LogicalDisk | Select-Object DeviceID, VolumeName, Size, FreeSpace, FileSystem, DriveType | ConvertTo-Json -Depth 3"
    );

    const parsed = JSON.parse(stdout) as LogicalDisk[] | LogicalDisk;
    const disks: LogicalDisk[] = Array.isArray(parsed) ? parsed : [parsed];

    const results: DiskInfo[] = [];

    for (const disk of disks) {
      const deviceId = disk.DeviceID;
      if (!deviceId || !this.identifiedDiskIds.includes(deviceId)) {
        continue;
      }

      const size = disk.Size ?? 0;
      const free = disk.FreeSpace ?? 0;

      if (size === 0) continue;

      results.push({
        id: deviceId,
        label: disk.VolumeName || deviceId,
        usedBytes: size - free,
        totalBytes: size,
      });
    }

    return results.sort((a, b) => a.label.localeCompare(b.label));
  }
}
