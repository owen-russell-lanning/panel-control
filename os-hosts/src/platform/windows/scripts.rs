pub(super) const CPU_INFO_SCRIPT: &str = r#"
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

pub(super) const CPU_TEMPERATURE_SCRIPT: &str = r#"
Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature |
  Where-Object { $_.InstanceName -match 'CPU|Processor|Package' } |
  ForEach-Object { [math]::Round($_.CurrentTemperature / 10 - 273.15, 1) } |
  ConvertTo-Json -Compress
"#;

pub(super) const CORE_AUDIO_SCRIPT: &str = r#"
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

pub(super) const FULLSCREEN_APP_SCRIPT: &str = r#"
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

pub(super) const RUNNING_PROCESSES_SCRIPT: &str = r#"
Get-CimInstance Win32_Process |
  Where-Object { $_.ExecutablePath } |
  Select-Object ProcessId, Name, ExecutablePath |
  ConvertTo-Json -Compress
"#;

pub(super) const DISKS_SCRIPT: &str = r#"
Get-CimInstance Win32_LogicalDisk -Filter 'DriveType = 3' |
  Select-Object DeviceID, Size, FreeSpace |
  ConvertTo-Json -Compress
"#;

pub(super) const STEAM_ROOTS_SCRIPT: &str = r#"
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
