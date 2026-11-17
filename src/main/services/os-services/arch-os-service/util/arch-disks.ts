import type { DiskInfo } from "../../../../../shared/types/disk-info";
import { statfsSync } from "node:fs";
import * as fsPromises from "node:fs/promises";
import { promisifyExecFile } from "../../../../../shared/utils/process.util";

const NETWORK_FILESYSTEMS = new Set([
  "9p",
  "afs",
  "ceph",
  "cifs",
  "davfs",
  "fuse.gvfsd-fuse",
  "fuse.rclone",
  "fuse.sshfs",
  "glusterfs",
  "nfs",
  "nfs4",
  "smb3",
  "sshfs",
]);

export class ArchDisks {
  public async getDisks(): Promise<DiskInfo[]> {
    const localDisks = await this.getLocalDisks();
    const networkDisks = await this.getNetworkDisks();
    return [...localDisks, ...networkDisks].sort(
      (left, right) => left.label.localeCompare(right.label)
    );
  }

  private async getLocalDisks(): Promise<DiskInfo[]> {
    const disks: DiskInfo[] = [];

    try {
      const blockDevices = await this.readBlockDevices();
      for (const device of blockDevices) {
        try {
          if (device.type !== "disk") continue;
          if (device.name.startsWith("zram")) continue;
          if (!device.size || device.size === 0) continue;

          const { used, mounted, available } = this.blockDeviceUsage(device);
          if (!mounted) continue;

          disks.push({
            id: device.path ?? "",
            label: device.name,
            usedBytes: available ? used : null,
            totalBytes: device.size,
          });
        } catch {
          // skip individual device on error
        }
      }
    } catch {
      // lsblk may not be available
    }

    return disks;
  }

  private async readBlockDevices(): Promise<BlockDevice[]> {
    let output: string;
    try {
      const { stdout } = await promisifyExecFile("lsblk", [
        "--json",
        "--bytes",
        "--output",
        "NAME,PATH,TYPE,SIZE,MOUNTPOINTS",
      ]);
      output = stdout;
    } catch {
      return [];
    }



    let parsed: { blockdevices?: unknown };
    try {
      parsed = JSON.parse(output);
    } catch {
      return [];
    }

    const devices = parsed.blockdevices;
    if (!Array.isArray(devices)) return [];

    return devices.map((device) => {
      const d = device as Record<string, unknown>;
      const rawSize = d.size;
      let size: number | undefined;
      if (typeof rawSize === "number") {
        size = rawSize;
      } else if (typeof rawSize === "string") {
        const parsed = Number(rawSize);
        if (Number.isFinite(parsed)) size = parsed;
      }
      return {
        name: typeof d.name === "string" ? d.name : "",
        path:
          typeof d.path === "string" ? d.path : undefined,
        type: typeof d.type === "string" ? d.type : "",
        size,
        mountpoints:
          Array.isArray(d.mountpoints)
            ? d.mountpoints.filter(
                (m): m is string => typeof m === "string"
              )
            : [],
        children: Array.isArray(d.children)
          ? (d.children as unknown[])
          : [],
      };
    });
  }

  private blockDeviceUsage(
    device: BlockDevice
  ): { used: number; mounted: boolean; available: boolean } {
    let used = 0;
    let mounted = false;
    let available = false;

    const mountpoints = Array.isArray(device.mountpoints)
      ? device.mountpoints
      : [];
    for (const mountpoint of mountpoints) {
      if (!mountpoint || mountpoint.startsWith("[")) continue;
      mounted = true;
      const usage = this.statPathUsage(mountpoint);
      if (usage) {
        used += usage.used;
        available = true;
      }
      break;
    }

    const children = Array.isArray(device.children)
      ? device.children
      : [];
    for (const child of children) {
      if (typeof child !== "object" || child === null) continue;
      const childDevice = child as BlockDevice;
      const { used: childUsed, mounted: childMounted, available: childAvailable } =
        this.blockDeviceUsage(childDevice);
      used += childUsed;
      mounted = mounted || childMounted;
      available = available || childAvailable;
    }

    return { used, mounted, available };
  }

  private statPathUsage(path: string): { used: number; total: number } | null {
    try {
      const stats = statfsSync(path);
      const blockSize = stats.bsize;
      const total = stats.blocks * blockSize;
      const used = (stats.blocks - stats.bavail) * blockSize;
      return { used, total };
    } catch {
      return null;
    }
  }

  private async getNetworkDisks(): Promise<DiskInfo[]> {
    const disks: DiskInfo[] = [];

    let mounts: string;
    try {
      mounts = await fsPromises.readFile("/proc/self/mounts", "utf8");
    } catch {
      return [];
    }

    for (const line of mounts.split("\n")) {
      const fields = line.split(/\s+/);
      const source = fields[0];
      const rawMountpoint = fields[1];
      const filesystem = fields[2];
      if (!source || !rawMountpoint || !filesystem) continue;
      if (!NETWORK_FILESYSTEMS.has(filesystem)) continue;

      const mountpoint = this.decodeMountPath(rawMountpoint);
      const paths = await this.getNetworkPaths(filesystem, mountpoint);

      for (const path of paths) {
        const stats = this.statPathUsage(path);
        const share = path
          .slice(mountpoint.length)
          .replace(/^\/+/, "")
          .toString();
        const label =
          filesystem === "fuse.gvfsd-fuse" && share
            ? share.replace("smb-share:server=", "").replace(",share=", "/")
            : source;

        disks.push({
          id: `network:${path}`,
          label,
          usedBytes: stats ? stats.used : null,
          totalBytes: stats ? stats.total : 0,
        });
      }
    }

    return disks;
  }

  private async getNetworkPaths(
    filesystem: string,
    mountpoint: string
  ): Promise<string[]> {
    if (filesystem === "fuse.gvfsd-fuse") {
      try {
        const entries = await fsPromises.readdir(mountpoint);
        const directories: string[] = [];
        for (const entry of entries) {
          try {
            const stat = await fsPromises.stat(`${mountpoint}/${entry}`);
            if (stat.isDirectory()) directories.push(`${mountpoint}/${entry}`);
          } catch {
            // skip
          }
        }
        return directories.length > 0 ? directories : [mountpoint];
      } catch {
        return [mountpoint];
      }
    }
    return [mountpoint];
  }

  private decodeMountPath(path: string): string {
    return path
      .replace(/\\040/g, " ")
      .replace(/\\011/g, "\t")
      .replace(/\\012/g, "\n")
      .replace(/\\134/g, "\\");
  }
}

interface BlockDevice {
  name: string;
  path?: string;
  type: string;
  size?: number;
  mountpoints: string[];
  children: unknown[];
}
