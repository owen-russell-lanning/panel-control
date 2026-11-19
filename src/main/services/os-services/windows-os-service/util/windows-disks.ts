import type { DiskInfo } from "../../../../../shared/types/disk-info";
import { promisifyExecFile } from "../../../../../shared/utils/process.util";

export class WindowsDisks {
  public async getDisks(): Promise<DiskInfo[]> {
    try {
      const { stdout } = await promisifyExecFile("wmic", [
        "logicaldisk",
        "get",
        "DeviceID,VolumeName,Size,FreeSpace,FileSystem,DriveType",
        "/format:csv",
      ]);

      const disks: DiskInfo[] = [];
      const lines = stdout.trim().split("\n");
      if (lines.length < 2) return disks;

      const headers = lines[0].split(",");
      const deviceIndex = headers.indexOf("DeviceID");
      const nameIndex = headers.indexOf("VolumeName");
      const sizeIndex = headers.indexOf("Size");
      const freeIndex = headers.indexOf("FreeSpace");
      const fsIndex = headers.indexOf("FileSystem");
      const typeIndex = headers.indexOf("DriveType");

      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(",");
        if (
          values.length <=
          Math.max(deviceIndex, nameIndex, sizeIndex, freeIndex, fsIndex, typeIndex)
        )
          continue;

        const deviceId = values[deviceIndex]?.trim();
        const name = values[nameIndex]?.trim() || deviceId;
        const size = parseInt(values[sizeIndex]?.trim() ?? "0", 10);
        const free = parseInt(values[freeIndex]?.trim() ?? "0", 10);
        const fileSystem = values[fsIndex]?.trim() ?? "";
        const driveType = parseInt(values[typeIndex]?.trim() ?? "0", 10);

        if (!deviceId || size === 0) continue;

        if (driveType === 4) {
          disks.push({
            id: `network:${deviceId}`,
            label: name,
            usedBytes: size - free,
            totalBytes: size,
          });
        } else if (driveType === 3 || driveType === 2) {
          disks.push({
            id: deviceId,
            label: name || deviceId,
            usedBytes: size - free,
            totalBytes: size,
          });
        }
      }

      return disks.sort((a, b) => a.label.localeCompare(b.label));
    } catch {
      return [];
    }
  }
}