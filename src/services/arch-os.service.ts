import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import * as winston from "winston";
import {
  AudioApplication,
  DiskInfo,
  FullscreenApp,
  GpuInfo,
  MonitoringHelperStatus,
  MusicTrack,
  SteamGameInstall,
  SteamGame,
} from "../types";
import { imageBufferToDataUrl } from "../utils";
import { CpuInfo, MemoryInfo, OsService } from "./os.service";
import { SteamGameMonitoringService } from "./steam-game-monitoring.service";
import { getInstalledSteamGameInstalls } from "./steam-game-install.service";

interface CpuTimes {
  idle: number;
  total: number;
}

interface BlockDevice {
  name: string;
  path: string;
  type: string;
  size: number;
  mountpoints?: Array<string | null>;
  children?: BlockDevice[];
}

function calculateUsage(previous: CpuTimes | undefined, current: CpuTimes | undefined): number {
  if (!previous || !current) {
    return 0;
  }
  const totalDelta = current.total - previous.total;
  if (totalDelta <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, 100 * (1 - (current.idle - previous.idle) / totalDelta)));
}

export class ArchOsService implements OsService {
  public readonly isRemote = false;
  private previousTimes: Map<string, CpuTimes>;
  private readonly gameMonitoringService: SteamGameMonitoringService;

  constructor(public readonly logger: winston.Logger) {
    this.previousTimes = ArchOsService.readCpuTimes();
    this.gameMonitoringService = new SteamGameMonitoringService(
      logger.child({ service: "SteamGameMonitoringService" })
    );
  }

  public getFullscreenApp(): FullscreenApp | null {
    if (process.env.XDG_SESSION_TYPE?.toLowerCase() === "wayland") {
      this.logger.debug("Fullscreen app detection is unavailable on Wayland");
      return null;
    }

    try {
      const activeWindowOutput = execFileSync(
        "xprop",
        ["-root", "_NET_ACTIVE_WINDOW"],
        { encoding: "utf-8", timeout: 2000 }
      );
      const windowId = /window id # (0x[0-9a-f]+)/i.exec(activeWindowOutput)?.[1];
      if (!windowId || windowId === "0x0") {
        return null;
      }

      const windowOutput = execFileSync(
        "xprop",
        [
          "-id",
          windowId,
          "_NET_WM_STATE",
          "_NET_WM_PID",
          "_NET_WM_NAME",
          "WM_NAME",
        ],
        { encoding: "utf-8", timeout: 2000 }
      );
      if (!/_NET_WM_STATE_FULLSCREEN/.test(windowOutput)) {
        return null;
      }

      const processId = Number(
        /_NET_WM_PID\(CARDINAL\)\s*=\s*(\d+)/.exec(windowOutput)?.[1]
      );
      if (!Number.isInteger(processId) || processId <= 0) {
        return null;
      }
      const executablePath = fs.readlinkSync(`/proc/${processId}/exe`);
      const processName = path.basename(executablePath);
      const windowTitle =
        /_NET_WM_NAME\([^)]*\)\s*=\s*"([^"]*)"/.exec(windowOutput)?.[1] ??
        /WM_NAME\([^)]*\)\s*=\s*"([^"]*)"/.exec(windowOutput)?.[1] ??
        "";
      let steamAppId: string | undefined;
      try {
        const environment = fs
          .readFileSync(`/proc/${processId}/environ`)
          .toString("utf-8")
          .split("\0");
        steamAppId = environment
          .map((entry) =>
            /^(?:STEAM_COMPAT_APP_ID|SteamAppId|SteamGameId)=(\d+)$/.exec(
              entry
            )?.[1]
          )
          .find(Boolean);
      } catch {
        this.logger.debug(`Unable to read game process environment for ${processId}`);
      }

      return { processId, processName, executablePath, windowTitle, steamAppId };
    } catch (error) {
      this.logger.debug(`Unable to detect fullscreen app: ${error}`);
      return null;
    }
  }

  public getRunningSteamGame(): FullscreenApp | null {
    return null;
  }

  public getGamesWithMonitoringInstalled(games: SteamGame[]): SteamGame[] {
    return this.gameMonitoringService.getGamesWithMonitoringInstalled(games);
  }

  public getSteamGameInstalls(): SteamGameInstall[] {
    return getInstalledSteamGameInstalls(this.logger);
  }

  public getMonitoringHelperStatus(): MonitoringHelperStatus {
    const executablePaths = new Set([
      ...(process.env.PATH ?? "")
        .split(path.delimiter)
        .filter(Boolean)
        .map((directory) => path.join(directory, "mangohud")),
      "/usr/bin/mangohud",
      "/usr/local/bin/mangohud",
      path.join(process.env.HOME ?? "", ".local", "bin", "mangohud"),
    ]);
    const installed = [...executablePaths].some((executablePath) => {
      try {
        fs.accessSync(executablePath, fs.constants.X_OK);
        return fs.statSync(executablePath).isFile();
      } catch {
        return false;
      }
    });
    return { name: "MangoHud", installed };
  }

  public setGameMonitoring(
    game: SteamGame,
    enabled: boolean,
    restoreOptions?: string
  ): string {
    return this.gameMonitoringService.setGameMonitoring(
      game,
      enabled,
      restoreOptions
    );
  }

  public getCpuInfo(): CpuInfo {
    const currentTimes = ArchOsService.readCpuTimes();
    const usage = calculateUsage(
      this.previousTimes.get("cpu"),
      currentTimes.get("cpu")
    );
    const coreUsage = [...currentTimes.entries()]
      .filter(([name]) => /^cpu\d+$/.test(name))
      .sort(([left], [right]) => Number(left.slice(3)) - Number(right.slice(3)))
      .map(([name, times]) =>
        calculateUsage(this.previousTimes.get(name), times)
      );
    this.previousTimes = currentTimes;

    const processorInfo = fs.readFileSync("/proc/cpuinfo", "utf-8");
    const speeds = [...processorInfo.matchAll(/^cpu MHz\s*:\s*([\d.]+)/gm)]
      .map((match) => Number(match[1]))
      .filter(Number.isFinite);
    return {
      usage,
      speedMHz:
        speeds.length > 0
          ? speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length
          : 0,
      coreUsage,
    };
  }

  public getCpuTemperatureC(): number | null {
    const temperatures: number[] = [];
    try {
      for (const sensor of fs.readdirSync("/sys/class/hwmon")) {
        const sensorPath = `/sys/class/hwmon/${sensor}`;
        let sensorName: string;
        try {
          sensorName = fs.readFileSync(`${sensorPath}/name`, "utf-8").trim();
        } catch {
          continue;
        }
        if (!/^(coretemp|k10temp|zenpower|cpu)/i.test(sensorName)) {
          continue;
        }
        for (const file of fs.readdirSync(sensorPath)) {
          if (/^temp\d+_input$/.test(file)) {
            const temperature = this.readTemperatureC(`${sensorPath}/${file}`);
            if (temperature !== null) {
              temperatures.push(temperature);
            }
          }
        }
      }
    } catch (error) {
      this.logger.debug(`Unable to enumerate CPU hwmon sensors: ${error}`);
    }
    try {
      for (const zone of fs.readdirSync("/sys/class/thermal")) {
        if (!/^thermal_zone\d+$/.test(zone)) {
          continue;
        }
        const zonePath = `/sys/class/thermal/${zone}`;
        let type: string;
        try {
          type = fs.readFileSync(`${zonePath}/type`, "utf-8").trim();
        } catch {
          continue;
        }
        if (!/(cpu|package)/i.test(type)) {
          continue;
        }
        const temperature = this.readTemperatureC(`${zonePath}/temp`);
        if (temperature !== null) {
          temperatures.push(temperature);
        }
      }
    } catch (error) {
      this.logger.debug(`Unable to enumerate CPU thermal zones: ${error}`);
    }

    return temperatures.length > 0
      ? Math.round(Math.max(...temperatures) * 10) / 10
      : null;
  }

  public getGpuTemperatureC(): number | null {
    const temperatures: number[] = [];
    try {
      for (const card of fs.readdirSync("/sys/class/drm")) {
        if (!/^card\d+$/.test(card)) {
          continue;
        }
        const hwmonPath = `/sys/class/drm/${card}/device/hwmon`;
        try {
          for (const sensor of fs.readdirSync(hwmonPath)) {
            this.collectSensorTemperatures(`${hwmonPath}/${sensor}`, temperatures);
          }
        } catch (error) {
          this.logger.debug(
            `Unable to enumerate GPU sensors for ${card}: ${error}`
          );
        }
      }
    } catch (error) {
      this.logger.debug(`Unable to enumerate GPU DRM sensors: ${error}`);
    }
    try {
      for (const sensor of fs.readdirSync("/sys/class/hwmon")) {
        const sensorPath = `/sys/class/hwmon/${sensor}`;
        let sensorName: string;
        try {
          sensorName = fs.readFileSync(`${sensorPath}/name`, "utf-8").trim();
        } catch {
          continue;
        }
        if (/^(amdgpu|nouveau|nvidia|i915|xe|radeon|gpu)/i.test(sensorName)) {
          this.collectSensorTemperatures(sensorPath, temperatures);
        }
      }
    } catch (error) {
      this.logger.debug(`Unable to enumerate GPU hwmon sensors: ${error}`);
    }
    try {
      for (const zone of fs.readdirSync("/sys/class/thermal")) {
        if (!/^thermal_zone\d+$/.test(zone)) {
          continue;
        }
        const zonePath = `/sys/class/thermal/${zone}`;
        let type: string;
        try {
          type = fs.readFileSync(`${zonePath}/type`, "utf-8").trim();
        } catch {
          continue;
        }
        if (!/gpu/i.test(type)) {
          continue;
        }
        const temperature = this.readTemperatureC(`${zonePath}/temp`);
        if (temperature !== null) {
          temperatures.push(temperature);
        }
      }
    } catch (error) {
      this.logger.debug(`Unable to enumerate GPU thermal zones: ${error}`);
    }

    return temperatures.length > 0
      ? Math.round(Math.max(...temperatures) * 10) / 10
      : null;
  }

  public getGpus(): GpuInfo[] {
    const pciNames = new Map<string, string>();
    try {
      const output = execFileSync("lspci", ["-D"], {
        encoding: "utf-8",
        timeout: 5000,
      });
      for (const line of output.split("\n")) {
        const match = line.match(
          /^([0-9a-f]{4}:[0-9a-f]{2}:[0-9a-f]{2}\.[0-7])\s+[^:]+:\s+(.+?)(?:\s+\(rev [^)]+\))?$/i
        );
        if (match) {
          const name = match[2].replace(
            /^(?:Advanced Micro Devices, Inc\. \[AMD\/ATI\]|NVIDIA Corporation|Intel Corporation)\s+/i,
            ""
          );
          pciNames.set(match[1].toLowerCase(), name);
        }
      }
    } catch (error) {
      this.logger.debug(`Unable to read GPU names from lspci: ${error}`);
    }

    try {
      return fs
        .readdirSync("/sys/class/drm")
        .filter((card) => /^card\d+$/.test(card))
        .flatMap((card) => {
          const devicePath = `/sys/class/drm/${card}/device`;
          if (!fs.existsSync(devicePath)) {
            return [];
          }
          const index = Number(card.slice(4));
          const vendor = this.readOptionalFile(`${devicePath}/vendor`);
          let pciAddress: string | undefined;
          try {
            pciAddress = fs.realpathSync(devicePath).split("/").pop();
          } catch (error) {
            this.logger.debug(
              `Unable to resolve GPU PCI address for ${card}: ${error}`
            );
          }
          const productName =
            this.readOptionalFile(`${devicePath}/product_name`) ??
            this.readOptionalFile(`${devicePath}/model_name`);
          const pciName = pciAddress
            ? pciNames.get(pciAddress.toLowerCase())
            : undefined;
          const vendorName =
            vendor === "0x1002"
              ? "AMD"
              : vendor === "0x10de"
                ? "NVIDIA"
                : vendor === "0x8086"
                  ? "Intel"
                  : "GPU";
          let usage: number | null = null;
          try {
            const value = Number(
              fs
                .readFileSync(`${devicePath}/gpu_busy_percent`, "utf-8")
                .trim()
            );
            if (Number.isFinite(value) && value >= 0 && value <= 100) {
              usage = value;
            }
          } catch (error) {
            this.logger.debug(`Unable to read GPU usage for ${card}: ${error}`);
          }
          const vramTotal = Number(
            this.readOptionalFile(`${devicePath}/mem_info_vram_total`)
          );
          const vramUsed = Number(
            this.readOptionalFile(`${devicePath}/mem_info_vram_used`)
          );
          const hasVram =
            Number.isFinite(vramTotal) &&
            vramTotal > 0 &&
            Number.isFinite(vramUsed) &&
            vramUsed >= 0;
          const label =
            productName ??
            pciName ??
            `${vendorName} GPU${pciAddress ? ` (${pciAddress})` : ` ${index}`}`;
          return {
            id: card,
            label: label.replace(
              /^Navi\s+48\b.*\b9070\s*XT\b.*$/i,
              "Radeon RX 9070 XT"
            ),
            usage,
            memoryUsedBytes: hasVram ? vramUsed : null,
            memoryTotalBytes: hasVram ? vramTotal : 0,
          };
        })
        .sort((left, right) => left.label.localeCompare(right.label));
    } catch (error) {
      this.logger.warn(`Failed to enumerate Linux GPUs: ${error}`);
      return [];
    }
  }

  public getMemoryInfo(): MemoryInfo {
    const memoryInfo = fs.readFileSync("/proc/meminfo", "utf-8");
    const totalKb = Number(memoryInfo.match(/^MemTotal:\s+(\d+)/m)?.[1]);
    const availableKb = Number(memoryInfo.match(/^MemAvailable:\s+(\d+)/m)?.[1]);
    if (totalKb <= 0 || !Number.isFinite(availableKb)) {
      return { usedBytes: 0, totalBytes: 0 };
    }
    return {
      usedBytes: Math.max(0, totalKb - availableKb) * 1024,
      totalBytes: totalKb * 1024,
    };
  }

  public getDisks(): DiskInfo[] {
    const disks: DiskInfo[] = [];
    try {
      const output = execFileSync(
        "lsblk",
        ["--json", "--bytes", "--output", "NAME,PATH,TYPE,SIZE,MOUNTPOINTS"],
        { encoding: "utf-8", timeout: 5000 }
      );
      const parsed = JSON.parse(output) as {
        blockdevices: BlockDevice[];
      };
      const getUsedBytes = (
        device: BlockDevice
      ): { bytes: number; available: boolean; mounted: boolean } => {
        let usedBytes = 0;
        let available = false;
        const mountpoint = device.mountpoints?.find(
          (candidate) => candidate && !candidate.startsWith("[")
        );
        let mounted = mountpoint !== undefined;
        if (mountpoint) {
          try {
            const stats = fs.statfsSync(mountpoint);
            usedBytes += Math.max(0, stats.blocks - stats.bavail) * stats.bsize;
            available = true;
          } catch (error) {
            this.logger.debug(
              `Unable to read disk usage for ${mountpoint}: ${error}`
            );
          }
        }
        for (const child of device.children ?? []) {
          const childUsage = getUsedBytes(child);
          usedBytes += childUsage.bytes;
          available ||= childUsage.available;
          mounted ||= childUsage.mounted;
        }
        return { bytes: usedBytes, available, mounted };
      };

      const localDisks = parsed.blockdevices
        .filter(
          (device) =>
            device.type === "disk" &&
            !device.name.startsWith("zram") &&
            device.size > 0
        )
        .flatMap((device) => {
          const usage = getUsedBytes(device);
          if (!usage.mounted) {
            return [];
          }
          return {
            id: device.path,
            label: device.name,
            usedBytes: usage.available ? usage.bytes : null,
            totalBytes: device.size,
          };
        });
      disks.push(...localDisks);
    } catch (error) {
      this.logger.warn(`Failed to enumerate Linux disks: ${error}`);
    }

    const networkFilesystems = new Set([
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
    try {
      const mountEntries = fs.readFileSync("/proc/self/mounts", "utf-8");
      for (const line of mountEntries.split("\n")) {
        const [source, rawMountpoint, filesystem] = line.split(/\s+/);
        if (
          !source ||
          !rawMountpoint ||
          !filesystem ||
          !networkFilesystems.has(filesystem)
        ) {
          continue;
        }
        const mountpoint = rawMountpoint.replace(
          /\\(040|011|012|134)/g,
          (_escape, code: string) => {
            switch (code) {
              case "040":
                return " ";
              case "011":
                return "\t";
              case "012":
                return "\n";
              case "134":
                return "\\";
              default:
                return _escape;
            }
          }
        );
        const paths =
          filesystem === "fuse.gvfsd-fuse"
            ? this.getGvfsSharePaths(mountpoint)
            : [mountpoint];
        for (const path of paths) {
          let usedBytes: number | null = null;
          let totalBytes = 0;
          try {
            const stats = fs.statfsSync(path);
            const availableBytes = stats.blocks * stats.bsize;
            if (availableBytes > 0) {
              totalBytes = availableBytes;
              usedBytes =
                Math.max(0, stats.blocks - stats.bavail) * stats.bsize;
            }
          } catch (error) {
            this.logger.debug(
              `Unable to read disk usage for ${path}: ${error}`
            );
          }
          const shareName = path.slice(mountpoint.length).replace(/^[/\\]/, "");
          const label =
            filesystem === "fuse.gvfsd-fuse" && shareName
              ? shareName
                  .replace(/^smb-share:server=/, "")
                  .replace(",share=", "/")
              : source;
          disks.push({
            id: `network:${path}`,
            label,
            usedBytes,
            totalBytes,
          });
        }
      }
    } catch (error) {
      this.logger.warn(`Failed to enumerate Linux network mounts: ${error}`);
    }

    return disks.sort((left, right) => left.label.localeCompare(right.label));
  }

  private getGvfsSharePaths(mountpoint: string): string[] {
    try {
      const shares = fs
        .readdirSync(mountpoint, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => `${mountpoint}/${entry.name}`);
      return shares.length > 0 ? shares : [mountpoint];
    } catch (error) {
      this.logger.debug(
        `Unable to enumerate GVFS shares at ${mountpoint}: ${error}`
      );
      return [mountpoint];
    }
  }

  private readTemperatureC(path: string): number | null {
    try {
      const temperature = Number(fs.readFileSync(path, "utf-8").trim()) / 1000;
      return Number.isFinite(temperature) &&
        temperature >= 0 &&
        temperature <= 150
        ? temperature
        : null;
    } catch (error) {
      this.logger.debug(
        `Unable to read CPU temperature from ${path}: ${error}`
      );
      return null;
    }
  }

  private collectSensorTemperatures(path: string, temperatures: number[]): void {
    try {
      for (const file of fs.readdirSync(path)) {
        if (!/^temp\d+_input$/.test(file)) {
          continue;
        }
        const temperature = this.readTemperatureC(`${path}/${file}`);
        if (temperature !== null) {
          temperatures.push(temperature);
        }
      }
    } catch (error) {
      this.logger.debug(`Unable to enumerate GPU sensor at ${path}: ${error}`);
    }
  }

  private readOptionalFile(path: string): string | undefined {
    try {
      const value = fs.readFileSync(path, "utf-8").trim();
      return value || undefined;
    } catch {
      return undefined;
    }
  }

  private static readCpuTimes(): Map<string, CpuTimes> {
    const cpuTimes = new Map<string, CpuTimes>();
    const lines = fs.readFileSync("/proc/stat", "utf-8").split("\n");
    for (const line of lines) {
      const match = line.match(/^(cpu\d*)\s+(.+)$/);
      if (!match) {
        continue;
      }
      const values = match[2].trim().split(/\s+/).map(Number);
      cpuTimes.set(match[1], {
        idle: values[3] + (values[4] ?? 0),
        total: values.reduce((sum, value) => sum + value, 0),
      });
    }
    return cpuTimes;
  }

  public getCurrentMusicTrack(): MusicTrack | null {
    try {
      const listOutput = execFileSync(
        "busctl",
        ["--user", "list", "--acquired", "--json=short"],
        { encoding: "utf8", timeout: 2000 }
      );
      const services = JSON.parse(listOutput) as Array<{ name?: string }>;
      const mprisServices = services
        .map((entry) => entry.name)
        .filter(
          (name): name is string =>
            typeof name === "string" && name.startsWith("org.mpris.MediaPlayer2.")
        );

      let pausedTrack: MusicTrack | null = null;

      for (const serviceName of mprisServices) {
        try {
          const rawProps = execFileSync(
            "busctl",
            [
              "--user",
              "call",
              "--json=short",
              serviceName,
              "/org/mpris/MediaPlayer2",
              "org.freedesktop.DBus.Properties",
              "GetAll",
              "s",
              "org.mpris.MediaPlayer2.Player",
            ],
            { encoding: "utf8", timeout: 2000 }
          );

          const props = JSON.parse(rawProps) as {
            data?: Array<Record<string, { type?: string; data?: unknown }>>;
          };
          const data = props.data?.[0];
          if (!data) {
            continue;
          }

          const playbackStatus = data.PlaybackStatus?.data as string | undefined;
          if (
            playbackStatus !== "Playing" &&
            playbackStatus !== "Paused" &&
            playbackStatus !== "Stopped"
          ) {
            continue;
          }

          const metadata = (data.Metadata?.data ?? {}) as Record<
            string,
            { type?: string; data?: unknown }
          >;

          const title =
            typeof metadata["xesam:title"]?.data === "string"
              ? (metadata["xesam:title"]?.data as string)
              : undefined;

          let artist: string | undefined;
          const artistData = metadata["xesam:artist"]?.data;
          if (Array.isArray(artistData) && artistData.length > 0) {
            artist = artistData.map(String).join(", ");
          } else if (typeof artistData === "string") {
            artist = artistData;
          }

          const album =
            typeof metadata["xesam:album"]?.data === "string"
              ? (metadata["xesam:album"]?.data as string)
              : undefined;

          const artUrl =
            typeof metadata["mpris:artUrl"]?.data === "string"
              ? (metadata["mpris:artUrl"]?.data as string)
              : undefined;

          const lengthMicroseconds =
            typeof metadata["mpris:length"]?.data === "number"
              ? (metadata["mpris:length"]?.data as number)
              : undefined;
          const lengthSeconds =
            lengthMicroseconds != null
              ? Math.round(lengthMicroseconds / 1000000)
              : undefined;

          const positionMicroseconds =
            typeof data.Position?.data === "number"
              ? (data.Position?.data as number)
              : undefined;
          const positionSeconds =
            positionMicroseconds != null
              ? Math.round(positionMicroseconds / 1000000)
              : undefined;

          let playerName = serviceName.replace("org.mpris.MediaPlayer2.", "");
          try {
            const rawIdentity = execFileSync(
              "busctl",
              [
                "--user",
                "call",
                "--json=short",
                serviceName,
                "/org/mpris/MediaPlayer2",
                "org.freedesktop.DBus.Properties",
                "Get",
                "ss",
                "org.mpris.MediaPlayer2",
                "Identity",
              ],
              { encoding: "utf8", timeout: 1000 }
            );
            const identityJson = JSON.parse(rawIdentity) as {
              data?: Array<{ data?: unknown }>;
            };
            const identity = identityJson.data?.[0]?.data;
            if (typeof identity === "string" && identity.trim().length > 0) {
              playerName = identity.trim();
            }
          } catch {
            // Keep default playerName
          }

          if (!title && !artist) {
            continue;
          }

          const track: MusicTrack = {
            player: playerName,
            playbackStatus,
            title: title || "Unknown Title",
            artist: artist || "Unknown Artist",
            album,
            artUrl,
            positionSeconds,
            lengthSeconds,
          };

          if (playbackStatus === "Playing") {
            return track;
          }

          if (!pausedTrack && playbackStatus === "Paused") {
            pausedTrack = track;
          }
        } catch {
          // Ignore failed queries for individual player
        }
      }

      return pausedTrack;
    } catch (error) {
      this.logger.debug(`Failed to retrieve current music track: ${error}`);
      return null;
    }
  }

  public getMasterVolume(): number {
    try {
      const output = execFileSync(
        "wpctl",
        ["get-volume", "@DEFAULT_AUDIO_SINK@"],
        { encoding: "utf8", timeout: 2000 }
      );
      const volume = /Volume:\s*([\d.]+)/.exec(output)?.[1];
      if (volume) {
        return Math.max(0, Math.min(100, Math.round(Number(volume) * 100)));
      }
    } catch {
      try {
        const output = execFileSync(
          "pactl",
          ["get-sink-volume", "@DEFAULT_SINK@"],
          { encoding: "utf8", timeout: 2000 }
        );
        const volume = /(\d+(?:\.\d+)?)%/.exec(output)?.[1];
        if (volume) {
          return Math.max(0, Math.min(100, Math.round(Number(volume))));
        }
      } catch (error) {
        throw new Error(
          `Unable to read system volume. Install or enable wpctl or pactl: ${error}`
        );
      }
    }
    throw new Error("Unable to parse the system volume from wpctl or pactl");
  }

  public setMasterVolume(volumePercent: number): number {
    if (!Number.isFinite(volumePercent) || volumePercent < 0 || volumePercent > 100) {
      throw new TypeError("Volume must be between 0 and 100");
    }
    const volume = Math.round(volumePercent);
    try {
      execFileSync(
        "wpctl",
        ["set-volume", "@DEFAULT_AUDIO_SINK@", `${volume / 100}`],
        { encoding: "utf8", timeout: 2000 }
      );
    } catch (wpctlError) {
      try {
        execFileSync(
          "pactl",
          ["set-sink-volume", "@DEFAULT_SINK@", `${volume}%`],
          { encoding: "utf8", timeout: 2000 }
        );
      } catch (pactlError) {
        throw new Error(
          `Unable to set system volume with wpctl (${wpctlError}) or pactl (${pactlError})`
        );
      }
    }
    return this.getMasterVolume();
  }

  public getAudioApplications(): AudioApplication[] {
    let output: string;
    try {
      output = execFileSync("pactl", ["list", "sink-inputs"], {
        encoding: "utf8",
        timeout: 3000,
      });
    } catch (error) {
      throw new Error(
        `Unable to list application audio streams with pactl: ${error}`
      );
    }

    const applications = new Map<
      string,
      { ids: number[]; name: string; volumes: number[] }
    >();
    const blocks = output.split(/(?=^Sink Input #\d+)/m);
    for (const block of blocks) {
      const inputId = Number(/^Sink Input #(\d+)/m.exec(block)?.[1]);
      if (!Number.isSafeInteger(inputId) || inputId <= 0) {
        continue;
      }
      const nameValue = /application\.name\s*=\s*("(?:\\.|[^"])*")/.exec(
        block
      )?.[1];
      const processId = Number(
        /application\.process\.id\s*=\s*"?(\d+)"?/.exec(block)?.[1]
      );
      const volume = Number(/Volume:.*?(\d+(?:\.\d+)?)%/s.exec(block)?.[1]);
      if (!nameValue || !Number.isFinite(volume)) {
        continue;
      }
      let name: string;
      try {
        name = JSON.parse(nameValue) as string;
      } catch {
        name = nameValue.slice(1, -1);
      }
      const key = Number.isSafeInteger(processId) && processId > 0
        ? `process:${processId}:${name}`
        : `input:${inputId}`;
      const application = applications.get(key) ?? {
        ids: [],
        name,
        volumes: [],
      };
      application.ids.push(inputId);
      application.volumes.push(volume);
      applications.set(key, application);
    }

    return [...applications.values()].map(({ ids, name, volumes }) => ({
      id: `sinks:${ids.join(",")}`,
      name,
      volume: Math.round(
        volumes.reduce((sum, value) => sum + value, 0) / volumes.length
      ),
    }));
  }

  public setAudioApplicationVolume(
    id: string,
    volumePercent: number
  ): void {
    if (
      !/^sinks:\d+(?:,\d+)*$/.test(id) ||
      !Number.isFinite(volumePercent) ||
      volumePercent < 0 ||
      volumePercent > 100
    ) {
      throw new TypeError("Invalid application volume request");
    }
    const sinkInputIds = id.slice("sinks:".length).split(",");
    if (sinkInputIds.length > 100) {
      throw new RangeError("Too many application audio streams");
    }
    for (const sinkInputId of sinkInputIds) {
      execFileSync(
        "pactl",
        [
          "set-sink-input-volume",
          sinkInputId,
          `${Math.round(volumePercent)}%`,
        ],
        { encoding: "utf8", timeout: 3000 }
      );
    }
  }

  public sendMusicCommand(command: "playPause" | "next" | "previous"): void {
    try {
      const listOutput = execFileSync(
        "busctl",
        ["--user", "list", "--acquired", "--json=short"],
        { encoding: "utf8", timeout: 2000 }
      );
      const services = JSON.parse(listOutput) as Array<{ name?: string }>;
      const mprisServices = services
        .map((entry) => entry.name)
        .filter(
          (name): name is string =>
            typeof name === "string" && name.startsWith("org.mpris.MediaPlayer2.")
        );

      let targetService = mprisServices[0];
      for (const serviceName of mprisServices) {
        try {
          const rawProps = execFileSync(
            "busctl",
            [
              "--user",
              "call",
              "--json=short",
              serviceName,
              "/org/mpris/MediaPlayer2",
              "org.freedesktop.DBus.Properties",
              "Get",
              "ss",
              "org.mpris.MediaPlayer2.Player",
              "PlaybackStatus",
            ],
            { encoding: "utf8", timeout: 1000 }
          );
          const props = JSON.parse(rawProps) as {
            data?: Array<{ data?: unknown }>;
          };
          if (props.data?.[0]?.data === "Playing") {
            targetService = serviceName;
            break;
          }
        } catch {
          // Check next service
        }
      }

      if (!targetService) {
        return;
      }

      const methodMap = {
        playPause: "PlayPause",
        next: "Next",
        previous: "Previous",
      } as const;

      execFileSync(
        "busctl",
        [
          "--user",
          "call",
          targetService,
          "/org/mpris/MediaPlayer2",
          "org.mpris.MediaPlayer2.Player",
          methodMap[command],
        ],
        { encoding: "utf8", timeout: 2000 }
      );
    } catch (error) {
      this.logger.debug(`Failed to send music command ${command}: ${error}`);
    }
  }

  public getDesktopBackgroundPath(): string | null {
    for (const readCandidate of [
      () => this.getGnomeBackgroundPath("org.gnome.desktop.background"),
      () => this.getGnomeBackgroundPath("org.cinnamon.desktop.background"),
      () => this.getMateBackgroundPath(),
      () => this.getXfceBackgroundPath(),
      () => this.getKdeBackgroundPath(),
    ]) {
      try {
        const backgroundPath = readCandidate();
        if (backgroundPath) {
          return backgroundPath;
        }
      } catch (error) {
        this.logger.debug(`Unable to read desktop background: ${error}`);
      }
    }
    return null;
  }

  public getDesktopBackgroundDataUrl(): string | null {
    const backgroundPath = this.getDesktopBackgroundPath();
    if (!backgroundPath) {
      return null;
    }
    try {
      return imageBufferToDataUrl(fs.readFileSync(backgroundPath));
    } catch (error) {
      this.logger.warn(
        `Unable to read desktop background at ${backgroundPath}: ${error}`
      );
      return null;
    }
  }

  private getGnomeBackgroundPath(schema: string): string | null {
    let preferDark = false;
    try {
      preferDark =
        this.readGsettingsString(
          "org.gnome.desktop.interface",
          "color-scheme"
        ) === "prefer-dark";
    } catch {
      this.logger.debug("Unable to read color-scheme preference");
    }
    const keys = preferDark
      ? ["picture-uri-dark", "picture-uri"]
      : ["picture-uri", "picture-uri-dark"];
    for (const key of keys) {
      const uri = this.readGsettingsString(schema, key);
      if (!uri) {
        continue;
      }
      const backgroundPath = uri.startsWith("file://")
        ? decodeURIComponent(uri.slice("file://".length))
        : uri;
      if (fs.existsSync(backgroundPath) && fs.statSync(backgroundPath).isFile()) {
        return backgroundPath;
      }
    }
    return null;
  }

  private readGsettingsString(schema: string, key: string): string | null {
    const output = execFileSync("gsettings", ["get", schema, key], {
      encoding: "utf-8",
      timeout: 2000,
    }).trim();
    if (!output || output === "''") {
      return null;
    }
    const unquoted = output.replace(/^'/, "").replace(/'$/, "");
    return unquoted || null;
  }

  private getMateBackgroundPath(): string | null {
    const backgroundPath = this.readGsettingsString(
      "org.mate.background",
      "picture-filename"
    );
    return backgroundPath &&
      fs.existsSync(backgroundPath) &&
      fs.statSync(backgroundPath).isFile()
      ? backgroundPath
      : null;
  }

  private getXfceBackgroundPath(): string | null {
    const listOutput = execFileSync(
      "xfconf-query",
      ["-c", "xfce4-desktop", "-l"],
      { encoding: "utf-8", timeout: 2000 }
    );
    const properties = listOutput
      .split("\n")
      .map((line) => line.trim())
      .filter((property) => /\/(last-image|image-path)$/.test(property));
    for (const property of properties) {
      const value = execFileSync(
        "xfconf-query",
        ["-c", "xfce4-desktop", "-p", property],
        { encoding: "utf-8", timeout: 2000 }
      ).trim();
      if (value && fs.existsSync(value) && fs.statSync(value).isFile()) {
        return value;
      }
    }
    return null;
  }

  private getKdeBackgroundPath(): string | null {
    const configPath = path.join(
      process.env.HOME ?? "",
      ".config",
      "plasma-org.kde.shell-appletsrc"
    );
    if (!fs.existsSync(configPath)) {
      return null;
    }
    const content = fs.readFileSync(configPath, "utf-8");
    const matches = Array.from(
      content.matchAll(/^\s*Image=(.+)$/gm),
      (match) => match[1].trim()
    );
    for (const match of matches) {
      const backgroundPath = match.startsWith("file://")
        ? decodeURIComponent(match.slice("file://".length))
        : match;
      if (
        fs.existsSync(backgroundPath) &&
        fs.statSync(backgroundPath).isFile()
      ) {
        return backgroundPath;
      }
    }
    return null;
  }
}
