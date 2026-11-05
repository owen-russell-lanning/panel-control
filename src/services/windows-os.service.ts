import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import * as winston from "winston";
import {
  DiskInfo,
  FullscreenApp,
  GpuInfo,
  MonitoringHelperStatus,
  MusicTrack,
  SteamGame,
} from "../types";
import { CpuInfo, MemoryInfo, OsService } from "./os.service";

const CPU_INFO_COMMAND =
  '$processors = Get-CimInstance Win32_Processor; $coreUsage = @(Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor | Where-Object { $_.Name -ne "_Total" } | Sort-Object { [int]$_.Name } | ForEach-Object { $_.PercentProcessorTime }); [PSCustomObject]@{ Usage = ($processors | Measure-Object LoadPercentage -Average).Average; SpeedMHz = ($processors | Measure-Object CurrentClockSpeed -Average).Average; CoreUsage = $coreUsage } | ConvertTo-Json -Compress';
const MEMORY_INFO_COMMAND =
  '$memory = Get-CimInstance Win32_OperatingSystem; "$($memory.TotalVisibleMemorySize),$($memory.FreePhysicalMemory)"';
const CPU_TEMPERATURE_COMMAND =
  "Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature | Where-Object { $_.InstanceName -match 'CPU|Processor|Package' } | ForEach-Object { [math]::Round($_.CurrentTemperature / 10 - 273.15, 1) } | ConvertTo-Json -Compress";
const DISK_INFO_COMMAND =
  'Get-CimInstance Win32_LogicalDisk -Filter "DriveType = 3" | Select-Object DeviceID, VolumeName, Size, FreeSpace | ConvertTo-Json -Compress';
const MASTER_VOLUME_COMMAND = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

[ComImport]
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDeviceEnumerator {
  [PreserveSig] int EnumAudioEndpoints(int dataFlow, int stateMask, out IntPtr devices);
  [PreserveSig] int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device);
}

[ComImport]
[Guid("D666063F-1587-4E43-81F1-B948E807363F")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDevice {
  [PreserveSig] int Activate(ref Guid iid, int clsContext, IntPtr activationParams, [MarshalAs(UnmanagedType.Interface)] out object interfacePointer);
  [PreserveSig] int OpenPropertyStore(int access, out IntPtr properties);
  [PreserveSig] int GetId(out IntPtr id);
  [PreserveSig] int GetState(out int state);
}

[ComImport]
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioEndpointVolume {
  [PreserveSig] int RegisterControlChangeNotify(IntPtr notify);
  [PreserveSig] int UnregisterControlChangeNotify(IntPtr notify);
  [PreserveSig] int GetChannelCount(out uint count);
  [PreserveSig] int SetMasterVolumeLevel(float level, ref Guid eventContext);
  [PreserveSig] int SetMasterVolumeLevelScalar(float level, ref Guid eventContext);
  [PreserveSig] int GetMasterVolumeLevel(out float level);
  [PreserveSig] int GetMasterVolumeLevelScalar(out float level);
}

public static class CoreAudioEndpoint {
  private static IAudioEndpointVolume GetEndpoint(out IMMDeviceEnumerator enumerator, out IMMDevice device) {
    var type = Type.GetTypeFromCLSID(new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E"));
    enumerator = (IMMDeviceEnumerator)Activator.CreateInstance(type);
    Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(0, 1, out device));
    var iid = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
    object endpoint;
    Marshal.ThrowExceptionForHR(device.Activate(ref iid, 23, IntPtr.Zero, out endpoint));
    return (IAudioEndpointVolume)endpoint;
  }

  public static float GetVolume() {
    IMMDeviceEnumerator enumerator;
    IMMDevice device;
    var endpoint = GetEndpoint(out enumerator, out device);
    float level;
    Marshal.ThrowExceptionForHR(endpoint.GetMasterVolumeLevelScalar(out level));
    Marshal.ReleaseComObject(endpoint);
    Marshal.ReleaseComObject(device);
    Marshal.ReleaseComObject(enumerator);
    return level;
  }

  public static void SetVolume(float level) {
    IMMDeviceEnumerator enumerator;
    IMMDevice device;
    var endpoint = GetEndpoint(out enumerator, out device);
    var eventContext = Guid.Empty;
    Marshal.ThrowExceptionForHR(endpoint.SetMasterVolumeLevelScalar(level, ref eventContext));
    Marshal.ReleaseComObject(endpoint);
    Marshal.ReleaseComObject(device);
    Marshal.ReleaseComObject(enumerator);
  }
}
"@
`;
const FULLSCREEN_APP_COMMAND = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public struct WindowRect { public int Left, Top, Right, Bottom; }
public static class ForegroundWindow {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out WindowRect rect);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
}
"@
$handle = [ForegroundWindow]::GetForegroundWindow()
if ($handle -ne [IntPtr]::Zero) {
  $rect = New-Object WindowRect
  $processId = [uint32]0
  if ([ForegroundWindow]::GetWindowRect($handle, [ref]$rect)) {
    [void][ForegroundWindow]::GetWindowThreadProcessId($handle, [ref]$processId)
    $screen = [System.Windows.Forms.Screen]::FromHandle($handle).Bounds
    if ($rect.Left -le $screen.Left -and $rect.Top -le $screen.Top -and $rect.Right -ge $screen.Right -and $rect.Bottom -ge $screen.Bottom) {
      $process = Get-Process -Id $processId -ErrorAction SilentlyContinue
      if ($process) {
        $exePath = ""
        try { $exePath = $process.Path } catch {}
        $title = New-Object System.Text.StringBuilder 1024
        [void][ForegroundWindow]::GetWindowText($handle, $title, $title.Capacity)
        [PSCustomObject]@{ ProcessId = $processId; ProcessName = $process.ProcessName; ExecutablePath = $exePath; WindowTitle = $title.ToString() } | ConvertTo-Json -Compress
      }
    }
  }
}`;

export class WindowsOsService implements OsService {
  constructor(public readonly logger: winston.Logger) {}

  public getGamesWithMonitoringInstalled(games: SteamGame[]): SteamGame[] {
    return games;
  }

  public getMonitoringHelperStatus(): MonitoringHelperStatus {
    const executable = process.env.PRESENTMON_PATH || "PresentMon.exe";
    const executableHasDirectory = path.isAbsolute(executable) ||
      executable.includes(path.sep) ||
      executable.includes("/");
    const installed = executableHasDirectory
      ? fs.existsSync(executable)
      : (process.env.PATH ?? "").split(path.delimiter).some((directory) =>
          fs.existsSync(path.join(directory, executable))
        );
    return { name: "PresentMon", installed };
  }

  public setGameMonitoring(
    _game: SteamGame,
    _enabled: boolean,
    restoreOptions?: string
  ): string | undefined {
    return restoreOptions;
  }

  public getFullscreenApp(): FullscreenApp | null {
    try {
      const output = execFileSync(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", FULLSCREEN_APP_COMMAND],
        { encoding: "utf-8", timeout: 5000 }
      ).trim();
      if (!output) {
        return null;
      }
      const parsed = JSON.parse(output) as {
        ProcessId: number;
        ProcessName: string;
        ExecutablePath: string;
        WindowTitle: string;
      };
      if (
        !Number.isFinite(parsed.ProcessId) ||
        !parsed.ProcessName ||
        !parsed.ExecutablePath
      ) {
        this.logger.debug(`Unexpected fullscreen app output: ${output}`);
        return null;
      }
      return {
        processId: parsed.ProcessId,
        processName: parsed.ProcessName,
        executablePath: parsed.ExecutablePath,
        windowTitle: parsed.WindowTitle ?? "",
      };
    } catch (error) {
      this.logger.debug(`Unable to detect fullscreen app: ${error}`);
      return null;
    }
  }

  public getCpuInfo(): CpuInfo {
    try {
      const output = execFileSync("powershell.exe", [
        "-NoProfile",
        "-Command",
        CPU_INFO_COMMAND,
      ], { encoding: "utf-8", timeout: 5000 });
      const parsed = JSON.parse(output.trim()) as {
        Usage: number;
        SpeedMHz: number;
        CoreUsage: number | number[];
      };
      const usage = Number(parsed.Usage);
      const speedMHz = Number(parsed.SpeedMHz);
      if (!Number.isFinite(usage) || !Number.isFinite(speedMHz)) {
        this.logger.warn(`Unexpected cpu info output: ${output}`);
        return { usage: 0, speedMHz: 0, coreUsage: [] };
      }
      const coreUsage = Array.isArray(parsed.CoreUsage)
        ? parsed.CoreUsage
        : [parsed.CoreUsage];
      return {
        usage,
        speedMHz,
        coreUsage: coreUsage
          .map(Number)
          .filter(Number.isFinite)
          .map((value) => Math.max(0, Math.min(100, value))),
      };
    } catch (error) {
      this.logger.warn(`Failed to read cpu info: ${error}`);
      return { usage: 0, speedMHz: 0, coreUsage: [] };
    }
  }

  public getCpuTemperatureC(): number | null {
    try {
      const output = execFileSync("powershell.exe", [
        "-NoProfile",
        "-Command",
        CPU_TEMPERATURE_COMMAND,
      ], { encoding: "utf-8", timeout: 5000 }).trim();
      if (!output) {
        return null;
      }
      const parsed = JSON.parse(output) as number | number[];
      const temperatures = (Array.isArray(parsed) ? parsed : [parsed])
        .map(Number)
        .filter((temperature) =>
          Number.isFinite(temperature) && temperature >= 0 && temperature <= 150
        );
      return temperatures.length > 0 ? Math.max(...temperatures) : null;
    } catch (error) {
      this.logger.warn(`Failed to read CPU temperature: ${error}`);
      return null;
    }
  }

  public getGpuTemperatureC(): number | null {
    try {
      const output = execFileSync("nvidia-smi", [
        "--query-gpu=temperature.gpu",
        "--format=csv,noheader,nounits",
      ], { encoding: "utf-8", timeout: 5000 });
      const readings = output.trim();
      if (!readings) {
        return null;
      }
      const temperatures = readings
        .split(/\r?\n/)
        .map(Number)
        .filter((temperature) =>
          Number.isFinite(temperature) && temperature >= 0 && temperature <= 150
        );
      return temperatures.length > 0 ? Math.max(...temperatures) : null;
    } catch (error) {
      this.logger.debug(`Unable to read GPU temperature: ${error}`);
      return null;
    }
  }

  public getGpus(): GpuInfo[] {
    try {
      const output = execFileSync("nvidia-smi", [
        "--query-gpu=index,name,utilization.gpu,memory.used,memory.total",
        "--format=csv,noheader,nounits",
      ], { encoding: "utf-8", timeout: 5000 });
      return output
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .flatMap((line) => {
          const [id, ...fields] = line.split(",").map((field) => field.trim());
          const memoryTotalMiB = Number(fields.pop());
          const memoryUsedMiB = Number(fields.pop());
          const usage = Number(fields.pop());
          const label = fields.join(", ");
          if (!id || !label) {
            return [];
          }
          const hasMemory =
            Number.isFinite(memoryUsedMiB) &&
            memoryUsedMiB >= 0 &&
            Number.isFinite(memoryTotalMiB) &&
            memoryTotalMiB > 0;
          return {
            id,
            label,
            usage:
              Number.isFinite(usage) && usage >= 0 && usage <= 100
                ? usage
                : null,
            memoryUsedBytes: hasMemory ? memoryUsedMiB * 1024 * 1024 : null,
            memoryTotalBytes: hasMemory ? memoryTotalMiB * 1024 * 1024 : 0,
          };
        });
    } catch (error) {
      this.logger.debug(`Unable to enumerate GPUs: ${error}`);
      return [];
    }
  }

  public getMemoryInfo(): MemoryInfo {
    try {
      const output = execFileSync("powershell.exe", [
        "-NoProfile",
        "-Command",
        MEMORY_INFO_COMMAND,
      ], { encoding: "utf-8", timeout: 5000 });
      const [totalKbText, freeKbText] = output.trim().split(",");
      const totalKb = Number(totalKbText);
      const freeKb = Number(freeKbText);
      if (!Number.isFinite(totalKb) || !Number.isFinite(freeKb) || totalKb <= 0) {
        this.logger.warn(`Unexpected memory info output: ${output}`);
        return { usedBytes: 0, totalBytes: 0 };
      }
      return {
        usedBytes: Math.max(0, totalKb - freeKb) * 1024,
        totalBytes: totalKb * 1024,
      };
    } catch (error) {
      this.logger.warn(`Failed to read memory info: ${error}`);
      return { usedBytes: 0, totalBytes: 0 };
    }
  }

  public getDisks(): DiskInfo[] {
    try {
      const output = execFileSync("powershell.exe", [
        "-NoProfile",
        "-Command",
        DISK_INFO_COMMAND,
      ], { encoding: "utf-8", timeout: 5000 });
      const parsed = JSON.parse(output.trim()) as {
        DeviceID: string;
        VolumeName?: string;
        Size: number;
        FreeSpace: number;
      } | Array<{
        DeviceID: string;
        VolumeName?: string;
        Size: number;
        FreeSpace: number;
      }>;
      const entries = Array.isArray(parsed) ? parsed : [parsed];
      return entries.flatMap((entry) => {
        const totalBytes = Number(entry.Size);
        const freeBytes = Number(entry.FreeSpace);
        if (!entry.DeviceID || !Number.isFinite(totalBytes) || totalBytes <= 0 || !Number.isFinite(freeBytes)) {
          return [];
        }
        return [{
          id: entry.DeviceID,
          label: entry.DeviceID,
          usedBytes: Math.max(0, totalBytes - freeBytes),
          totalBytes,
        }];
      });
    } catch (error) {
      this.logger.warn(`Failed to read disk usage: ${error}`);
      return [];
    }
  }

  public getCurrentMusicTrack(): MusicTrack | null {
    return null;
  }

  public sendMusicCommand(_command: "playPause" | "next" | "previous"): void {
    // No-op for windows
  }

  public getMasterVolume(): number {
    const output = execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `${MASTER_VOLUME_COMMAND}[CoreAudioEndpoint]::GetVolume()`,
      ],
      { encoding: "utf-8", timeout: 5000 }
    ).trim();
    const volume = Number(output);
    if (!Number.isFinite(volume) || volume < 0 || volume > 1) {
      throw new Error(`Unexpected system volume response: ${output}`);
    }
    return Math.round(volume * 100);
  }

  public setMasterVolume(volumePercent: number): number {
    if (!Number.isFinite(volumePercent) || volumePercent < 0 || volumePercent > 100) {
      throw new TypeError("Volume must be between 0 and 100");
    }
    const volume = Math.round(volumePercent) / 100;
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `${MASTER_VOLUME_COMMAND}[CoreAudioEndpoint]::SetVolume(${volume})`,
      ],
      { encoding: "utf-8", timeout: 5000 }
    );
    return this.getMasterVolume();
  }

  public getDesktopBackgroundPath(): string | null {
    try {
      const output = execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-Command",
          "(Get-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name WallPaper).WallPaper",
        ],
        { encoding: "utf-8", timeout: 5000 }
      ).trim();
      if (output && fs.existsSync(output)) {
        return output;
      }
    } catch (error) {
      this.logger.debug(`Unable to read desktop background: ${error}`);
    }

    const transcodedWallpaper = process.env.APPDATA
      ? path.join(
          process.env.APPDATA,
          "Microsoft",
          "Windows",
          "Themes",
          "TranscodedWallpaper"
        )
      : undefined;
    if (transcodedWallpaper && fs.existsSync(transcodedWallpaper)) {
      return transcodedWallpaper;
    }
    return null;
  }
}
