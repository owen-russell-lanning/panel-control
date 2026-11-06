use crate::backend::{
    AudioApplication, CpuInfo, DiskInfo, FullscreenApp, GpuInfo, MemoryInfo,
    MonitoringHelperStatus, MusicTrack, OsBackend, SteamGame, SteamGameInstall,
};
use base64::{engine::general_purpose::STANDARD, Engine};
use regex::Regex;
use serde_json::Value;
use std::{
    env, fs,
    io::Read,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    thread,
    time::{Duration, Instant},
};

const CPU_INFO_SCRIPT: &str = r#"
$processors = @(Get-CimInstance Win32_Processor)
$coreUsage = @(Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor |
  Where-Object { $_.Name -ne '_Total' } |
  Sort-Object { [int]$_.Name } |
  ForEach-Object { $_.PercentProcessorTime })
$total = Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'"
[PSCustomObject]@{
  Usage = [double]$total.PercentProcessorTime
  SpeedMHz = [double](($processors | Measure-Object CurrentClockSpeed -Average).Average)
  CoreUsage = $coreUsage
} | ConvertTo-Json -Compress
"#;

const CPU_TEMPERATURE_SCRIPT: &str = r#"
Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature |
  Where-Object { $_.InstanceName -match 'CPU|Processor|Package' } |
  ForEach-Object { [math]::Round($_.CurrentTemperature / 10 - 273.15, 1) } |
  ConvertTo-Json -Compress
"#;

const CORE_AUDIO_SCRIPT: &str = r#"
Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface PanelAudioDeviceEnumerator {
  [PreserveSig] int EnumAudioEndpoints(int flow, int state, out IntPtr devices);
  [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out PanelAudioDevice device);
}
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface PanelAudioDevice {
  [PreserveSig] int Activate(ref Guid iid, int context, IntPtr parameters, [MarshalAs(UnmanagedType.Interface)] out object result);
  [PreserveSig] int OpenPropertyStore(int access, out IntPtr store);
  [PreserveSig] int GetId(out IntPtr id);
  [PreserveSig] int GetState(out int state);
}
[ComImport, Guid("BFA971F1-4D5E-40BB-935E-967039BFBEE4"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface PanelAudioSessionManager {
  [PreserveSig] int GetAudioSessionControl(ref Guid session, uint flags, out PanelAudioSessionControl control);
  [PreserveSig] int GetSimpleAudioVolume(ref Guid session, uint flags, out PanelSimpleAudioVolume volume);
}
[ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface PanelAudioSessionManager2 : PanelAudioSessionManager {
  [PreserveSig] int GetSessionEnumerator(out PanelAudioSessionEnumerator sessions);
  [PreserveSig] int RegisterSessionNotification(IntPtr notification);
  [PreserveSig] int UnregisterSessionNotification(IntPtr notification);
  [PreserveSig] int RegisterDuckNotification([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr notification);
  [PreserveSig] int UnregisterDuckNotification(IntPtr notification);
}
[ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface PanelAudioSessionEnumerator {
  [PreserveSig] int GetCount(out int count);
  [PreserveSig] int GetSession(int index, out PanelAudioSessionControl control);
}
[ComImport, Guid("F4B1A599-7266-4319-A8CA-E70ACB11E8CD"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface PanelAudioSessionControl {
  [PreserveSig] int GetState(out int state);
  [PreserveSig] int GetDisplayName([MarshalAs(UnmanagedType.LPWStr)] out string name);
  [PreserveSig] int SetDisplayName([MarshalAs(UnmanagedType.LPWStr)] string name, ref Guid context);
  [PreserveSig] int GetIconPath([MarshalAs(UnmanagedType.LPWStr)] out string path);
  [PreserveSig] int SetIconPath([MarshalAs(UnmanagedType.LPWStr)] string path, ref Guid context);
  [PreserveSig] int GetGroupingParam(out Guid group);
  [PreserveSig] int SetGroupingParam(ref Guid group, ref Guid context);
  [PreserveSig] int RegisterAudioSessionNotification(IntPtr notification);
  [PreserveSig] int UnregisterAudioSessionNotification(IntPtr notification);
}
[ComImport, Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface PanelAudioSessionControl2 : PanelAudioSessionControl {
  [PreserveSig] int GetSessionIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string id);
  [PreserveSig] int GetSessionInstanceIdentifier([MarshalAs(UnmanagedType.LPWStr)] out string id);
  [PreserveSig] int GetProcessId(out uint processId);
  [PreserveSig] int IsSystemSoundsSession();
  [PreserveSig] int SetDuckingPreference(bool optOut);
}
[ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface PanelSimpleAudioVolume {
  [PreserveSig] int SetMasterVolume(float volume, ref Guid context);
  [PreserveSig] int GetMasterVolume(out float volume);
  [PreserveSig] int SetMute(bool muted, ref Guid context);
  [PreserveSig] int GetMute(out bool muted);
}
[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface PanelAudioEndpointVolume {
  [PreserveSig] int RegisterControlChangeNotify(IntPtr notification);
  [PreserveSig] int UnregisterControlChangeNotify(IntPtr notification);
  [PreserveSig] int GetChannelCount(out uint count);
  [PreserveSig] int SetMasterVolumeLevel(float level, ref Guid context);
  [PreserveSig] int SetMasterVolumeLevelScalar(float level, ref Guid context);
  [PreserveSig] int GetMasterVolumeLevel(out float level);
  [PreserveSig] int GetMasterVolumeLevelScalar(out float level);
}
public class PanelAudioSessionData {
  public int ProcessId { get; set; }
  public string Name { get; set; }
  public int Volume { get; set; }
}
public static class PanelCoreAudio {
  private static PanelAudioDevice GetDevice(out PanelAudioDeviceEnumerator enumerator) {
    var type = Type.GetTypeFromCLSID(new Guid("BCDE0395-E52F-467C-8E3D-C4579291692E"));
    enumerator = (PanelAudioDeviceEnumerator)Activator.CreateInstance(type);
    PanelAudioDevice device;
    Marshal.ThrowExceptionForHR(enumerator.GetDefaultAudioEndpoint(0, 1, out device));
    return device;
  }
  public static float GetMasterVolume() {
    PanelAudioDeviceEnumerator enumerator;
    var device = GetDevice(out enumerator);
    var iid = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
    object result;
    Marshal.ThrowExceptionForHR(device.Activate(ref iid, 23, IntPtr.Zero, out result));
    var endpoint = (PanelAudioEndpointVolume)result;
    float volume;
    Marshal.ThrowExceptionForHR(endpoint.GetMasterVolumeLevelScalar(out volume));
    Marshal.ReleaseComObject(endpoint); Marshal.ReleaseComObject(device); Marshal.ReleaseComObject(enumerator);
    return volume;
  }
  public static void SetMasterVolume(float volume) {
    PanelAudioDeviceEnumerator enumerator;
    var device = GetDevice(out enumerator);
    var iid = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
    object result;
    Marshal.ThrowExceptionForHR(device.Activate(ref iid, 23, IntPtr.Zero, out result));
    var endpoint = (PanelAudioEndpointVolume)result;
    var context = Guid.Empty;
    Marshal.ThrowExceptionForHR(endpoint.SetMasterVolumeLevelScalar(volume, ref context));
    Marshal.ReleaseComObject(endpoint); Marshal.ReleaseComObject(device); Marshal.ReleaseComObject(enumerator);
  }
  private static PanelAudioSessionEnumerator GetSessions(out PanelAudioSessionManager2 manager, out PanelAudioDevice device, out PanelAudioDeviceEnumerator enumerator) {
    device = GetDevice(out enumerator);
    var iid = new Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F");
    object result;
    Marshal.ThrowExceptionForHR(device.Activate(ref iid, 23, IntPtr.Zero, out result));
    manager = (PanelAudioSessionManager2)result;
    PanelAudioSessionEnumerator sessions;
    Marshal.ThrowExceptionForHR(manager.GetSessionEnumerator(out sessions));
    return sessions;
  }
  public static PanelAudioSessionData[] GetActiveSessions() {
    PanelAudioSessionManager2 manager; PanelAudioDevice device; PanelAudioDeviceEnumerator enumerator;
    var sessions = GetSessions(out manager, out device, out enumerator);
    var results = new List<PanelAudioSessionData>();
    int count; Marshal.ThrowExceptionForHR(sessions.GetCount(out count));
    for (int i = 0; i < count; i++) {
      PanelAudioSessionControl control;
      if (sessions.GetSession(i, out control) < 0 || control == null) continue;
      int state; uint processId;
      if (control.GetState(out state) >= 0 && state == 0 &&
          ((PanelAudioSessionControl2)control).GetProcessId(out processId) >= 0 && processId > 0) {
        float volume; var simple = (PanelSimpleAudioVolume)control;
        if (simple.GetMasterVolume(out volume) >= 0) {
          string name = ""; control.GetDisplayName(out name);
          if (String.IsNullOrWhiteSpace(name)) name = "Application " + processId;
          results.Add(new PanelAudioSessionData { ProcessId = (int)processId, Name = name, Volume = (int)Math.Round(volume * 100) });
        }
      }
      Marshal.ReleaseComObject(control);
    }
    Marshal.ReleaseComObject(sessions); Marshal.ReleaseComObject(manager); Marshal.ReleaseComObject(device); Marshal.ReleaseComObject(enumerator);
    return results.ToArray();
  }
  public static bool SetProcessVolume(int processId, float level) {
    PanelAudioSessionManager2 manager; PanelAudioDevice device; PanelAudioDeviceEnumerator enumerator;
    var sessions = GetSessions(out manager, out device, out enumerator);
    int count; Marshal.ThrowExceptionForHR(sessions.GetCount(out count));
    bool found = false;
    for (int i = 0; i < count; i++) {
      PanelAudioSessionControl control;
      if (sessions.GetSession(i, out control) < 0 || control == null) continue;
      int state; uint sessionProcessId;
      if (control.GetState(out state) >= 0 && state == 0 &&
          ((PanelAudioSessionControl2)control).GetProcessId(out sessionProcessId) >= 0 &&
          sessionProcessId == (uint)processId) {
        var context = Guid.Empty;
        Marshal.ThrowExceptionForHR(((PanelSimpleAudioVolume)control).SetMasterVolume(level, ref context));
        found = true;
      }
      Marshal.ReleaseComObject(control);
    }
    Marshal.ReleaseComObject(sessions); Marshal.ReleaseComObject(manager); Marshal.ReleaseComObject(device); Marshal.ReleaseComObject(enumerator);
    return found;
  }
}
"@
"#;

const FULLSCREEN_APP_SCRIPT: &str = r#"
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
}
"#;

const RUNNING_PROCESSES_SCRIPT: &str = r#"
Get-CimInstance Win32_Process |
  Where-Object { $_.ExecutablePath } |
  Select-Object ProcessId, Name, ExecutablePath |
  ConvertTo-Json -Compress
"#;

const DISKS_SCRIPT: &str = r#"
Get-CimInstance Win32_LogicalDisk -Filter 'DriveType = 3' |
  Select-Object DeviceID, Size, FreeSpace |
  ConvertTo-Json -Compress
"#;

const STEAM_ROOTS_SCRIPT: &str = r#"
$paths = @(
  [Environment]::GetEnvironmentVariable('ProgramFiles(x86)')
  [Environment]::GetEnvironmentVariable('ProgramFiles')
  [Environment]::GetEnvironmentVariable('LOCALAPPDATA')
)
$steam = Get-ItemProperty -Path 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue
if ($steam.SteamPath) { $paths += $steam.SteamPath }
$paths | Where-Object { $_ } | ForEach-Object {
  if (Test-Path (Join-Path $_ 'steamapps')) { (Resolve-Path $_).Path }
  elseif (Test-Path (Join-Path (Join-Path $_ 'Steam') 'steamapps')) {
    (Resolve-Path (Join-Path $_ 'Steam')).Path
  }
} | Sort-Object -Unique
"#;

pub struct WindowsBackend;

impl OsBackend for WindowsBackend {
    fn get_cpu_info(&self) -> Result<CpuInfo, String> {
        let value: Value = parse_json(&run_powershell(CPU_INFO_SCRIPT, &[])?)?;
        let core_usage = value
            .get("CoreUsage")
            .map(json_number_array)
            .unwrap_or_default();
        Ok(CpuInfo {
            usage: value.get("Usage").and_then(Value::as_f64).unwrap_or(0.0),
            speed_mhz: value.get("SpeedMHz").and_then(Value::as_f64).unwrap_or(0.0),
            core_usage,
        })
    }

    fn get_cpu_temperature_c(&self) -> Result<Option<f64>, String> {
        let output = match run_powershell(CPU_TEMPERATURE_SCRIPT, &[]) {
            Ok(output) => output,
            Err(error) => {
                tracing::debug!("Windows CPU temperature is unavailable: {error}");
                return Ok(None);
            }
        };
        let Some(value) = parse_optional_json(&output)? else {
            return Ok(None);
        };
        Ok(json_number_array(&value)
            .into_iter()
            .filter(|value| (0.0..=150.0).contains(value))
            .reduce(f64::max))
    }

    fn get_gpu_temperature_c(&self) -> Result<Option<f64>, String> {
        let output = match run_program(
            "nvidia-smi",
            &[
                "--query-gpu=temperature.gpu",
                "--format=csv,noheader,nounits",
            ],
            &[],
        ) {
            Ok(output) => output,
            Err(_) => return Ok(None),
        };
        Ok(output
            .lines()
            .filter_map(|line| line.trim().parse::<f64>().ok())
            .filter(|value| (0.0..=150.0).contains(value))
            .reduce(f64::max))
    }

    fn get_gpus(&self) -> Result<Vec<GpuInfo>, String> {
        let output = match run_program(
            "nvidia-smi",
            &[
                "--query-gpu=index,name,utilization.gpu,memory.used,memory.total",
                "--format=csv,noheader,nounits",
            ],
            &[],
        ) {
            Ok(output) => output,
            Err(_) => return Ok(Vec::new()),
        };
        Ok(output.lines().filter_map(parse_nvidia_gpu_line).collect())
    }

    fn get_fullscreen_app(&self) -> Result<Option<FullscreenApp>, String> {
        let output = run_powershell(FULLSCREEN_APP_SCRIPT, &[])?;
        let Some(value) = parse_optional_json(&output)? else {
            return Ok(None);
        };
        let process_id = value
            .get("ProcessId")
            .and_then(Value::as_u64)
            .and_then(|value| u32::try_from(value).ok());
        let process_name = value.get("ProcessName").and_then(Value::as_str);
        let executable_path = value.get("ExecutablePath").and_then(Value::as_str);
        let (Some(process_id), Some(process_name), Some(executable_path)) =
            (process_id, process_name, executable_path)
        else {
            return Ok(None);
        };
        Ok(Some(FullscreenApp {
            process_id,
            process_name: process_name.to_string(),
            executable_path: executable_path.to_string(),
            window_title: value
                .get("WindowTitle")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string(),
            steam_app_id: None,
        }))
    }

    fn get_running_steam_game(&self) -> Result<Option<FullscreenApp>, String> {
        let installs = get_steam_game_installs()?;
        let output = run_powershell(RUNNING_PROCESSES_SCRIPT, &[])?;
        let Some(value) = parse_optional_json(&output)? else {
            return Ok(None);
        };
        let processes = value.as_array().cloned().unwrap_or_else(|| vec![value]);
        for process in processes {
            let Some(executable_path) = process.get("ExecutablePath").and_then(Value::as_str)
            else {
                continue;
            };
            let Some(install) = installs
                .iter()
                .find(|install| path_is_within(executable_path, &install.path))
            else {
                continue;
            };
            let process_id = process
                .get("ProcessId")
                .and_then(Value::as_u64)
                .and_then(|value| u32::try_from(value).ok());
            let process_name = process.get("Name").and_then(Value::as_str);
            let (Some(process_id), Some(process_name)) = (process_id, process_name) else {
                continue;
            };
            return Ok(Some(FullscreenApp {
                process_id,
                process_name: process_name.to_string(),
                executable_path: executable_path.to_string(),
                window_title: String::new(),
                steam_app_id: Some(install.app_id.clone()),
            }));
        }
        Ok(None)
    }

    fn get_steam_game_installs(&self) -> Result<Vec<SteamGameInstall>, String> {
        get_steam_game_installs()
    }

    fn get_games_with_monitoring_installed(
        &self,
        games: Vec<SteamGame>,
    ) -> Result<Vec<SteamGame>, String> {
        Ok(games)
    }

    fn get_monitoring_helper_status(&self) -> Result<MonitoringHelperStatus, String> {
        let executable =
            env::var("PRESENTMON_PATH").unwrap_or_else(|_| "PresentMon.exe".to_string());
        let installed = if executable.contains('\\') || executable.contains('/') {
            Path::new(&executable).is_file()
        } else {
            env::var_os("PATH")
                .into_iter()
                .flat_map(|paths| env::split_paths(&paths).collect::<Vec<_>>())
                .any(|directory| directory.join(&executable).is_file())
        };
        Ok(MonitoringHelperStatus {
            name: "PresentMon".to_string(),
            installed,
        })
    }

    fn set_game_monitoring(
        &self,
        _game: SteamGame,
        _enabled: bool,
    ) -> Result<Option<String>, String> {
        Ok(None)
    }

    fn get_memory_info(&self) -> Result<MemoryInfo, String> {
        let script = r#"
$memory = Get-CimInstance Win32_OperatingSystem
[PSCustomObject]@{
  TotalBytes = [uint64]$memory.TotalVisibleMemorySize * 1024
  FreeBytes = [uint64]$memory.FreePhysicalMemory * 1024
} | ConvertTo-Json -Compress
"#;
        let value: Value = parse_json(&run_powershell(script, &[])?)?;
        let total_bytes = value.get("TotalBytes").and_then(Value::as_u64).unwrap_or(0);
        let free_bytes = value.get("FreeBytes").and_then(Value::as_u64).unwrap_or(0);
        Ok(MemoryInfo {
            used_bytes: total_bytes.saturating_sub(free_bytes),
            total_bytes,
        })
    }

    fn get_disks(&self) -> Result<Vec<DiskInfo>, String> {
        let output = run_powershell(DISKS_SCRIPT, &[])?;
        let Some(value) = parse_optional_json(&output)? else {
            return Ok(Vec::new());
        };
        let entries = value.as_array().cloned().unwrap_or_else(|| vec![value]);
        Ok(entries
            .into_iter()
            .filter_map(|entry| {
                let id = entry.get("DeviceID")?.as_str()?.to_string();
                let total_bytes = json_u64(entry.get("Size")?)?;
                let free_bytes = json_u64(entry.get("FreeSpace")?)?;
                (total_bytes > 0).then_some(DiskInfo {
                    label: id.clone(),
                    id,
                    used_bytes: Some(total_bytes.saturating_sub(free_bytes)),
                    total_bytes,
                })
            })
            .collect())
    }

    fn get_current_music_track(&self) -> Result<Option<MusicTrack>, String> {
        Ok(None)
    }

    fn send_music_command(&self, _command: &str) -> Result<(), String> {
        Ok(())
    }

    fn get_master_volume(&self) -> Result<u32, String> {
        let script =
            format!("{CORE_AUDIO_SCRIPT}[math]::Round([PanelCoreAudio]::GetMasterVolume() * 100)");
        run_powershell(&script, &[])?
            .trim()
            .parse::<u32>()
            .map_err(|error| format!("Invalid master volume response: {error}"))
    }

    fn set_master_volume(&self, volume_percent: u32) -> Result<u32, String> {
        if volume_percent > 100 {
            return Err("Volume must be between 0 and 100".into());
        }
        let script = format!(
            "{CORE_AUDIO_SCRIPT}[PanelCoreAudio]::SetMasterVolume([double]$env:PANEL_CONTROL_VOLUME / 100.0)"
        );
        run_powershell(
            &script,
            &[("PANEL_CONTROL_VOLUME", volume_percent.to_string())],
        )?;
        self.get_master_volume()
    }

    fn get_audio_applications(&self) -> Result<Vec<AudioApplication>, String> {
        let script = format!(
            "{CORE_AUDIO_SCRIPT}ConvertTo-Json -InputObject @([PanelCoreAudio]::GetActiveSessions()) -Compress"
        );
        let output = run_powershell(&script, &[])?;
        let Some(value) = parse_optional_json(&output)? else {
            return Ok(Vec::new());
        };
        let sessions = value.as_array().cloned().unwrap_or_else(|| vec![value]);
        let mut applications = std::collections::BTreeMap::<u32, (String, Vec<u32>)>::new();
        for session in sessions {
            let Some(process_id) = session
                .get("ProcessId")
                .and_then(Value::as_u64)
                .and_then(|value| u32::try_from(value).ok())
            else {
                continue;
            };
            let Some(volume) = session
                .get("Volume")
                .and_then(Value::as_u64)
                .and_then(|value| u32::try_from(value).ok())
            else {
                continue;
            };
            let name = session
                .get("Name")
                .and_then(Value::as_str)
                .filter(|name| !name.is_empty())
                .unwrap_or("Application");
            let entry = applications
                .entry(process_id)
                .or_insert_with(|| (name.to_string(), Vec::new()));
            entry.1.push(volume);
        }
        Ok(applications
            .into_iter()
            .filter_map(|(process_id, (name, volumes))| {
                let volume = (!volumes.is_empty())
                    .then(|| volumes.iter().sum::<u32>() / volumes.len() as u32)?;
                Some(AudioApplication {
                    id: format!("pid:{process_id}"),
                    name,
                    volume,
                })
            })
            .collect())
    }

    fn set_audio_application_volume(&self, id: &str, volume_percent: u32) -> Result<(), String> {
        let process_id = id
            .strip_prefix("pid:")
            .and_then(|value| value.parse::<u32>().ok())
            .filter(|value| *value > 0)
            .ok_or_else(|| "Invalid audio application ID".to_string())?;
        if volume_percent > 100 {
            return Err("Volume must be between 0 and 100".into());
        }
        let script = format!(
            "{CORE_AUDIO_SCRIPT}if (-not [PanelCoreAudio]::SetProcessVolume([int]$env:PANEL_CONTROL_PROCESS_ID, [double]$env:PANEL_CONTROL_VOLUME / 100.0)) {{ throw 'Application audio session is no longer active' }}"
        );
        run_powershell(
            &script,
            &[
                ("PANEL_CONTROL_PROCESS_ID", process_id.to_string()),
                ("PANEL_CONTROL_VOLUME", volume_percent.to_string()),
            ],
        )?;
        Ok(())
    }

    fn get_desktop_background_data_url(&self) -> Result<Option<String>, String> {
        let script = r#"
$wallpaper = (Get-ItemProperty -Path 'HKCU:\Control Panel\Desktop' -Name WallPaper -ErrorAction SilentlyContinue).WallPaper
if ($wallpaper -and (Test-Path -LiteralPath $wallpaper)) { (Resolve-Path -LiteralPath $wallpaper).Path }
"#;
        let output = run_powershell(script, &[])?;
        let wallpaper_path = (!output.trim().is_empty())
            .then(|| PathBuf::from(output.trim()))
            .filter(|path| path.is_file())
            .or_else(|| {
                env::var_os("APPDATA")
                    .map(PathBuf::from)
                    .map(|app_data| {
                        app_data
                            .join("Microsoft")
                            .join("Windows")
                            .join("Themes")
                            .join("TranscodedWallpaper")
                    })
                    .filter(|path| path.is_file())
            });
        let Some(wallpaper_path) = wallpaper_path else {
            return Ok(None);
        };
        if !wallpaper_path.is_file() {
            return Ok(None);
        }
        let image = fs::read(&wallpaper_path)
            .map_err(|error| format!("Unable to read wallpaper: {error}"))?;
        let mime = match wallpaper_path
            .extension()
            .and_then(|value| value.to_str())
            .unwrap_or_default()
            .to_ascii_lowercase()
            .as_str()
        {
            "png" => "image/png",
            "gif" => "image/gif",
            "bmp" => "image/bmp",
            "webp" => "image/webp",
            _ => "image/jpeg",
        };
        Ok(Some(format!(
            "data:{mime};base64,{}",
            STANDARD.encode(image)
        )))
    }
}

fn run_powershell(script: &str, variables: &[(&str, String)]) -> Result<String, String> {
    run_program_with_env(
        "powershell.exe",
        &["-NoProfile", "-NonInteractive", "-Command", script],
        variables,
    )
}

fn run_program(
    program: &str,
    args: &[&str],
    variables: &[(&str, String)],
) -> Result<String, String> {
    run_program_with_env(program, args, variables)
}

fn run_program_with_env(
    program: &str,
    args: &[&str],
    variables: &[(&str, String)],
) -> Result<String, String> {
    let mut child = Command::new(program)
        .args(args)
        .envs(variables.iter().map(|(key, value)| (*key, value)))
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|error| format!("Unable to start {program}: {error}"))?;
    let mut stdout = child
        .stdout
        .take()
        .ok_or_else(|| format!("{program} stdout was unavailable"))?;
    let mut stderr = child
        .stderr
        .take()
        .ok_or_else(|| format!("{program} stderr was unavailable"))?;
    let stdout_reader = thread::spawn(move || {
        let mut output = Vec::new();
        stdout.read_to_end(&mut output).map(|_| output)
    });
    let stderr_reader = thread::spawn(move || {
        let mut output = Vec::new();
        stderr.read_to_end(&mut output).map(|_| output)
    });
    let deadline = Instant::now() + Duration::from_secs(10);
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if Instant::now() < deadline => thread::sleep(Duration::from_millis(20)),
            Ok(None) => {
                child
                    .kill()
                    .map_err(|error| format!("Unable to stop {program}: {error}"))?;
                let _ = child.wait();
                return Err(format!("{program} timed out"));
            }
            Err(error) => return Err(format!("Unable to wait for {program}: {error}")),
        }
    };
    let stdout = stdout_reader
        .join()
        .map_err(|_| format!("{program} stdout reader failed"))?
        .map_err(|error| format!("Unable to read {program} output: {error}"))?;
    let stderr = stderr_reader
        .join()
        .map_err(|_| format!("{program} stderr reader failed"))?
        .map_err(|error| format!("Unable to read {program} error output: {error}"))?;
    if !status.success() {
        return Err(format!(
            "{program} exited with {status}: {}",
            String::from_utf8_lossy(&stderr).trim()
        ));
    }
    Ok(String::from_utf8_lossy(&stdout).to_string())
}

fn parse_json<T: serde::de::DeserializeOwned>(output: &str) -> Result<T, String> {
    serde_json::from_str(output.trim())
        .map_err(|error| format!("Unable to parse command output: {error}"))
}

fn parse_optional_json(output: &str) -> Result<Option<Value>, String> {
    let output = output.trim();
    if output.is_empty() {
        Ok(None)
    } else {
        parse_json(output).map(Some)
    }
}

fn json_number_array(value: &Value) -> Vec<f64> {
    value
        .as_array()
        .map(|values| values.iter().filter_map(Value::as_f64).collect())
        .or_else(|| value.as_f64().map(|value| vec![value]))
        .unwrap_or_default()
}

fn json_u64(value: &Value) -> Option<u64> {
    value
        .as_u64()
        .or_else(|| value.as_str().and_then(|text| text.parse().ok()))
}

fn parse_nvidia_gpu_line(line: &str) -> Option<GpuInfo> {
    let mut fields = line.split(',').map(str::trim);
    let id = fields.next()?.to_string();
    let label = fields.next()?.to_string();
    let usage = fields.next()?.parse::<f64>().ok();
    let memory_used_mib = fields.next()?.parse::<u64>().ok();
    let memory_total_mib = fields.next()?.parse::<u64>().ok()?;
    let has_memory = memory_total_mib > 0;
    Some(GpuInfo {
        id,
        label,
        usage: usage.filter(|value| (0.0..=100.0).contains(value)),
        memory_used_bytes: has_memory.then(|| memory_used_mib.unwrap_or_default() * 1024 * 1024),
        memory_total_bytes: memory_total_mib * 1024 * 1024,
    })
}

fn get_steam_game_installs() -> Result<Vec<SteamGameInstall>, String> {
    let roots = run_powershell(STEAM_ROOTS_SCRIPT, &[])?;
    let mut libraries = Vec::new();
    for root in roots.lines().map(str::trim).filter(|path| !path.is_empty()) {
        let root = PathBuf::from(root);
        libraries.push(root.clone());
        let library_file = root.join("steamapps").join("libraryfolders.vdf");
        let Ok(contents) = fs::read_to_string(library_file) else {
            continue;
        };
        let expression = Regex::new(r#""path"\s+"((?:\\.|[^"])*)""#).unwrap();
        libraries.extend(
            expression
                .captures_iter(&contents)
                .filter_map(|capture| capture.get(1))
                .map(|value| PathBuf::from(decode_vdf_value(value.as_str()))),
        );
    }
    libraries.sort();
    libraries.dedup();
    let manifest_filename = Regex::new(r"(?i)^appmanifest_(\d+)\.acf$").unwrap();
    let mut installs = Vec::new();
    for library in libraries {
        let steam_apps = library.join("steamapps");
        let Ok(entries) = fs::read_dir(&steam_apps) else {
            continue;
        };
        for entry in entries.flatten() {
            let filename = entry.file_name().to_string_lossy().to_string();
            let Some(app_id) = manifest_filename
                .captures(&filename)
                .and_then(|capture| capture.get(1))
                .map(|value| value.as_str().to_string())
            else {
                continue;
            };
            let Ok(contents) = fs::read_to_string(entry.path()) else {
                continue;
            };
            let app_id = vdf_value(&contents, "appid").unwrap_or(app_id);
            let Some(name) = vdf_value(&contents, "name") else {
                continue;
            };
            if is_steam_runtime(&name) {
                continue;
            }
            let Some(install_directory) = vdf_value(&contents, "installdir") else {
                continue;
            };
            let install_path = steam_apps.join("common").join(install_directory);
            if !install_path.is_dir() {
                continue;
            }
            let path = fs::canonicalize(&install_path).unwrap_or(install_path);
            installs.push(SteamGameInstall {
                path: path.to_string_lossy().to_string(),
                app_id,
                name,
            });
        }
    }
    installs.sort_by(|left, right| left.app_id.cmp(&right.app_id));
    installs.dedup_by(|left, right| left.app_id == right.app_id);
    Ok(installs)
}

fn vdf_value(contents: &str, key: &str) -> Option<String> {
    let expression =
        Regex::new(&format!(r#""{}"\s+"((?:\\.|[^"])*)""#, regex::escape(key))).ok()?;
    expression
        .captures(contents)
        .and_then(|capture| capture.get(1))
        .map(|value| decode_vdf_value(value.as_str()))
}

fn decode_vdf_value(value: &str) -> String {
    value.replace("\\\"", "\"").replace("\\\\", "\\")
}

fn is_steam_runtime(name: &str) -> bool {
    Regex::new(r"(?i)^(steam linux runtime|proton(?:\s|$)|steamworks common redistributables)")
        .unwrap()
        .is_match(name)
}

fn path_is_within(candidate: &str, root: &str) -> bool {
    let candidate = candidate.replace('/', "\\").to_ascii_lowercase();
    let root = root
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_ascii_lowercase();
    candidate
        .strip_prefix(&root)
        .map(|relative| relative.starts_with('\\') && relative.len() > 1)
        .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn game_path_match_is_case_insensitive_and_requires_directory_boundary() {
        assert!(path_is_within(
            r"C:\SteamLibrary\steamapps\common\Game\game.exe",
            r"c:\steamlibrary\steamapps\common\game"
        ));
        assert!(!path_is_within(
            r"C:\SteamLibrary\steamapps\common\GameTwo\game.exe",
            r"C:\SteamLibrary\steamapps\common\Game"
        ));
    }

    #[test]
    fn nvidia_gpu_fields_are_parsed_into_api_shape() {
        let gpu = parse_nvidia_gpu_line("0, Example GPU, 75, 1024, 8192").expect("valid GPU line");
        assert_eq!(gpu.id, "0");
        assert_eq!(gpu.label, "Example GPU");
        assert_eq!(gpu.usage, Some(75.0));
        assert_eq!(gpu.memory_used_bytes, Some(1024 * 1024 * 1024));
        assert_eq!(gpu.memory_total_bytes, 8192 * 1024 * 1024);
    }
}
