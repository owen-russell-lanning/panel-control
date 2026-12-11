
import { promisifyExecFile } from "../../../../../shared/utils/process.util";

const MAX_VOLUME = 100;
const SINKS_PREFIX = "sinks:";

interface WindowsAudioSession {
  Id: string;
  ProcessId: number;
  Name: string;
  Volume: number;
}

function encodeSinkIds(ids: number[]): string {
  return `${SINKS_PREFIX}${ids.join(",")}`;
}

function decodeSinkIds(id: string): number[] {
  const ids = id
    .replace(/^sinks:/, "")
    .split(",")
    .map((value) => parseInt(value, 10));

  if (
    !id.startsWith(SINKS_PREFIX) ||
    ids.length === 0 ||
    ids.length > 100 ||
    ids.some((value) => !Number.isInteger(value) || value <= 0)
  ) {
    throw new Error("Invalid application volume request");
  }

  return ids;
}

const WINDOWS_AUDIO_SOURCE = String.raw`
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;

public class WindowsAudioSession
{
    public string Id { get; set; }
    public int ProcessId { get; set; }
    public string Name { get; set; }
    public float Volume { get; set; }
}

public static class WindowsAudioCore
{
    private static void Check(int hr)
    {
        Marshal.ThrowExceptionForHR(hr);
    }

    private static IMMDeviceEnumerator GetDeviceEnumerator()
    {
        return (IMMDeviceEnumerator)new MMDeviceEnumerator();
    }

    private static object Activate(IMMDevice device, string iid)
    {
        Guid guid = new Guid(iid);
        object instance;

        Check(device.Activate(
            ref guid,
            23,
            IntPtr.Zero,
            out instance
        ));

        return instance;
    }

    public static WindowsAudioSession[] GetSessions()
    {
        var results = new List<WindowsAudioSession>();

        IMMDeviceEnumerator deviceEnumerator = null;
        IMMDeviceCollection devices = null;

        try
        {
            deviceEnumerator = GetDeviceEnumerator();

            // Enumerate active playback devices.
            Check(deviceEnumerator.EnumAudioEndpoints(
                0,
                1,
                out devices
            ));

            uint deviceCount;
            Check(devices.GetCount(out deviceCount));

            for (uint deviceIndex = 0; deviceIndex < deviceCount; deviceIndex++)
            {
                IMMDevice device = null;
                IAudioSessionManager2 manager = null;
                IAudioSessionEnumerator sessionEnumerator = null;

                try
                {
                    Check(devices.Item(deviceIndex, out device));

                    manager = (IAudioSessionManager2)Activate(
                        device,
                        "77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"
                    );

                    Check(manager.GetSessionEnumerator(
                        out sessionEnumerator
                    ));

                    int sessionCount;
                    Check(sessionEnumerator.GetCount(out sessionCount));

                    for (int i = 0; i < sessionCount; i++)
                    {
                        IAudioSessionControl sessionControl = null;

                        try
                        {
                            Check(sessionEnumerator.GetSession(
                                i,
                                out sessionControl
                            ));

                            var control2 =
                                (IAudioSessionControl2)sessionControl;

                            int state;
                            Check(control2.GetState(out state));

                            // Only include active sessions.
                            if (state != 1)
                                continue;

                            int processId;
                            Check(control2.GetProcessId(out processId));

                            if (processId <= 0)
                                continue;

                            string sessionId;
                            Check(control2.GetSessionInstanceIdentifier(
                                out sessionId
                            ));

                            string displayName = null;
                            control2.GetDisplayName(out displayName);

                            string name = displayName;

                            if (String.IsNullOrWhiteSpace(name))
                            {
                                try
                                {
                                    using (var process =
                                        Process.GetProcessById(processId))
                                    {
                                        name = process.ProcessName;
                                    }
                                }
                                catch
                                {
                                    name = "Unknown";
                                }
                            }

                            var simpleVolume =
                                (ISimpleAudioVolume)sessionControl;

                            float volume;
                            Check(simpleVolume.GetMasterVolume(out volume));

                            results.Add(new WindowsAudioSession
                            {
                                Id = sessionId,
                                ProcessId = processId,
                                Name = name,
                                Volume = volume * 100.0f
                            });
                        }
                        catch
                        {
                            // Ignore sessions that cannot be queried.
                        }
                        finally
                        {
                            if (sessionControl != null)
                                Marshal.ReleaseComObject(sessionControl);
                        }
                    }
                }
                catch
                {
                    // Continue if an individual output device fails.
                }
                finally
                {
                    if (sessionEnumerator != null)
                        Marshal.ReleaseComObject(sessionEnumerator);

                    if (manager != null)
                        Marshal.ReleaseComObject(manager);

                    if (device != null)
                        Marshal.ReleaseComObject(device);
                }
            }
        }
        finally
        {
            if (devices != null)
                Marshal.ReleaseComObject(devices);

            if (deviceEnumerator != null)
                Marshal.ReleaseComObject(deviceEnumerator);
        }

        return results.ToArray();
    }

    public static void SetProcessVolume(int[] processIds, float volume)
    {
        if (volume < 0.0f || volume > 1.0f)
            throw new ArgumentOutOfRangeException("volume");

        var targetIds = new HashSet<int>(processIds);

        IMMDeviceEnumerator deviceEnumerator = null;
        IMMDeviceCollection devices = null;

        try
        {
            deviceEnumerator = GetDeviceEnumerator();

            Check(deviceEnumerator.EnumAudioEndpoints(
                0,
                1,
                out devices
            ));

            uint deviceCount;
            Check(devices.GetCount(out deviceCount));

            for (uint deviceIndex = 0; deviceIndex < deviceCount; deviceIndex++)
            {
                IMMDevice device = null;
                IAudioSessionManager2 manager = null;
                IAudioSessionEnumerator sessionEnumerator = null;

                try
                {
                    Check(devices.Item(deviceIndex, out device));

                    manager = (IAudioSessionManager2)Activate(
                        device,
                        "77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"
                    );

                    Check(manager.GetSessionEnumerator(
                        out sessionEnumerator
                    ));

                    int sessionCount;
                    Check(sessionEnumerator.GetCount(out sessionCount));

                    for (int i = 0; i < sessionCount; i++)
                    {
                        IAudioSessionControl sessionControl = null;

                        try
                        {
                            Check(sessionEnumerator.GetSession(
                                i,
                                out sessionControl
                            ));

                            var control2 =
                                (IAudioSessionControl2)sessionControl;

                            int state;
                            Check(control2.GetState(out state));

                            if (state != 1)
                                continue;

                            int processId;
                            Check(control2.GetProcessId(out processId));

                            if (!targetIds.Contains(processId))
                                continue;

                            var simpleVolume =
                                (ISimpleAudioVolume)sessionControl;

                            Guid context = Guid.Empty;

                            Check(simpleVolume.SetMasterVolume(
                                volume,
                                ref context
                            ));
                        }
                        finally
                        {
                            if (sessionControl != null)
                                Marshal.ReleaseComObject(sessionControl);
                        }
                    }
                }
                finally
                {
                    if (sessionEnumerator != null)
                        Marshal.ReleaseComObject(sessionEnumerator);

                    if (manager != null)
                        Marshal.ReleaseComObject(manager);

                    if (device != null)
                        Marshal.ReleaseComObject(device);
                }
            }
        }
        finally
        {
            if (devices != null)
                Marshal.ReleaseComObject(devices);

            if (deviceEnumerator != null)
                Marshal.ReleaseComObject(deviceEnumerator);
        }
    }

    public static float GetMasterVolume()
    {
        IMMDeviceEnumerator deviceEnumerator = null;
        IMMDevice device = null;
        IAudioEndpointVolume volume = null;

        try
        {
            deviceEnumerator = GetDeviceEnumerator();

            // Default playback device, multimedia role.
            Check(deviceEnumerator.GetDefaultAudioEndpoint(
                0,
                1,
                out device
            ));

            volume = (IAudioEndpointVolume)Activate(
                device,
                "5CDF2C82-841E-4546-9722-0CF74078229A"
            );

            float level;
            Check(volume.GetMasterVolumeLevelScalar(out level));

            return level * 100.0f;
        }
        finally
        {
            if (volume != null)
                Marshal.ReleaseComObject(volume);

            if (device != null)
                Marshal.ReleaseComObject(device);

            if (deviceEnumerator != null)
                Marshal.ReleaseComObject(deviceEnumerator);
        }
    }

    public static void SetMasterVolume(float level)
    {
        if (level < 0.0f || level > 1.0f)
            throw new ArgumentOutOfRangeException("level");

        IMMDeviceEnumerator deviceEnumerator = null;
        IMMDevice device = null;
        IAudioEndpointVolume volume = null;

        try
        {
            deviceEnumerator = GetDeviceEnumerator();

            Check(deviceEnumerator.GetDefaultAudioEndpoint(
                0,
                1,
                out device
            ));

            volume = (IAudioEndpointVolume)Activate(
                device,
                "5CDF2C82-841E-4546-9722-0CF74078229A"
            );

            Guid context = Guid.Empty;

            Check(volume.SetMasterVolumeLevelScalar(
                level,
                ref context
            ));
        }
        finally
        {
            if (volume != null)
                Marshal.ReleaseComObject(volume);

            if (device != null)
                Marshal.ReleaseComObject(device);

            if (deviceEnumerator != null)
                Marshal.ReleaseComObject(deviceEnumerator);
        }
    }
}

// MMDeviceEnumerator
[ComImport]
[Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
class MMDeviceEnumerator
{
}

// IMMDeviceEnumerator
[ComImport]
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator
{
    [PreserveSig]
    int EnumAudioEndpoints(
        int dataFlow,
        int stateMask,
        out IMMDeviceCollection devices
    );

    [PreserveSig]
    int GetDefaultAudioEndpoint(
        int dataFlow,
        int role,
        out IMMDevice device
    );

    [PreserveSig]
    int GetDevice(
        [MarshalAs(UnmanagedType.LPWStr)] string id,
        out IMMDevice device
    );

    [PreserveSig]
    int RegisterEndpointNotificationCallback(IntPtr callback);

    [PreserveSig]
    int UnregisterEndpointNotificationCallback(IntPtr callback);
}

// IMMDeviceCollection
[ComImport]
[Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceCollection
{
    [PreserveSig]
    int GetCount(out uint count);

    [PreserveSig]
    int Item(uint index, out IMMDevice device);
}

// IMMDevice
[ComImport]
[Guid("D666063F-1587-4E43-81F1-B948E807363F")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice
{
    [PreserveSig]
    int Activate(
        ref Guid iid,
        int clsCtx,
        IntPtr activationParams,
        [MarshalAs(UnmanagedType.IUnknown)]
        out object instance
    );

    [PreserveSig]
    int OpenPropertyStore(int access, IntPtr properties);

    [PreserveSig]
    int GetId(out IntPtr id);

    [PreserveSig]
    int GetState(out int state);
}

// IAudioSessionManager2
[ComImport]
[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionManager2
{
    [PreserveSig]
    int GetAudioSessionControl(
        ref Guid sessionGuid,
        int streamFlags,
        out IAudioSessionControl sessionControl
    );

    [PreserveSig]
    int GetSimpleAudioVolume(
        ref Guid sessionGuid,
        int streamFlags,
        out ISimpleAudioVolume volume
    );

    [PreserveSig]
    int GetSessionEnumerator(
        out IAudioSessionEnumerator enumerator
    );

    [PreserveSig]
    int RegisterSessionNotification(IntPtr notification);

    [PreserveSig]
    int UnregisterSessionNotification(IntPtr notification);
}

// IAudioSessionEnumerator
[ComImport]
[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionEnumerator
{
    [PreserveSig]
    int GetCount(out int count);

    [PreserveSig]
    int GetSession(
        int index,
        out IAudioSessionControl sessionControl
    );
}

// IAudioSessionControl
[ComImport]
[Guid("F4B1A599-7266-4319-A8CA-E70ACB11E8CD")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionControl
{
    [PreserveSig]
    int GetState(out int state);

    [PreserveSig]
    int GetDisplayName(
        [MarshalAs(UnmanagedType.LPWStr)] out string name
    );

    [PreserveSig]
    int SetDisplayName(
        [MarshalAs(UnmanagedType.LPWStr)] string name,
        ref Guid context
    );

    [PreserveSig]
    int GetIconPath(
        [MarshalAs(UnmanagedType.LPWStr)] out string path
    );

    [PreserveSig]
    int SetIconPath(
        [MarshalAs(UnmanagedType.LPWStr)] string path,
        ref Guid context
    );

    [PreserveSig]
    int GetGroupingParam(out Guid grouping);

    [PreserveSig]
    int SetGroupingParam(
        ref Guid grouping,
        ref Guid context
    );

    [PreserveSig]
    int RegisterAudioSessionNotification(IntPtr notification);

    [PreserveSig]
    int UnregisterAudioSessionNotification(IntPtr notification);
}

// IAudioSessionControl2
[ComImport]
[Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionControl2
{
    [PreserveSig]
    int GetState(out int state);

    [PreserveSig]
    int GetDisplayName(
        [MarshalAs(UnmanagedType.LPWStr)] out string name
    );

    [PreserveSig]
    int SetDisplayName(
        [MarshalAs(UnmanagedType.LPWStr)] string name,
        ref Guid context
    );

    [PreserveSig]
    int GetIconPath(
        [MarshalAs(UnmanagedType.LPWStr)] out string path
    );

    [PreserveSig]
    int SetIconPath(
        [MarshalAs(UnmanagedType.LPWStr)] string path,
        ref Guid context
    );

    [PreserveSig]
    int GetGroupingParam(out Guid grouping);

    [PreserveSig]
    int SetGroupingParam(
        ref Guid grouping,
        ref Guid context
    );

    [PreserveSig]
    int RegisterAudioSessionNotification(IntPtr notification);

    [PreserveSig]
    int UnregisterAudioSessionNotification(IntPtr notification);

    [PreserveSig]
    int GetSessionIdentifier(
        [MarshalAs(UnmanagedType.LPWStr)] out string identifier
    );

    [PreserveSig]
    int GetSessionInstanceIdentifier(
        [MarshalAs(UnmanagedType.LPWStr)] out string identifier
    );

    [PreserveSig]
    int GetProcessId(out int processId);

    [PreserveSig]
    int IsSystemSoundsSession();

    [PreserveSig]
    int SetDuckingPreference(
        [MarshalAs(UnmanagedType.Bool)] bool optOut
    );
}

// ISimpleAudioVolume
[ComImport]
[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISimpleAudioVolume
{
    [PreserveSig]
    int SetMasterVolume(float volume, ref Guid context);

    [PreserveSig]
    int GetMasterVolume(out float volume);

    [PreserveSig]
    int SetMute(
        [MarshalAs(UnmanagedType.Bool)] bool mute,
        ref Guid context
    );

    [PreserveSig]
    int GetMute(
        [MarshalAs(UnmanagedType.Bool)] out bool mute
    );
}

// IAudioEndpointVolume
[ComImport]
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume
{
    [PreserveSig]
    int RegisterControlChangeNotify(IntPtr notify);

    [PreserveSig]
    int UnregisterControlChangeNotify(IntPtr notify);

    [PreserveSig]
    int GetChannelCount(out uint channelCount);

    [PreserveSig]
    int SetMasterVolumeLevel(float level, ref Guid context);

    [PreserveSig]
    int SetMasterVolumeLevelScalar(float level, ref Guid context);

    [PreserveSig]
    int GetMasterVolumeLevel(out float level);

    [PreserveSig]
    int GetMasterVolumeLevelScalar(out float level);

    [PreserveSig]
    int SetChannelVolumeLevel(uint channel, float level, ref Guid context);

    [PreserveSig]
    int SetChannelVolumeLevelScalar(uint channel, float level, ref Guid context);

    [PreserveSig]
    int GetChannelVolumeLevel(uint channel, out float level);

    [PreserveSig]
    int GetChannelVolumeLevelScalar(uint channel, out float level);

    [PreserveSig]
    int SetMute(
        [MarshalAs(UnmanagedType.Bool)] bool mute,
        ref Guid context
    );

    [PreserveSig]
    int GetMute(
        [MarshalAs(UnmanagedType.Bool)] out bool mute
    );

    [PreserveSig]
    int GetVolumeStepInfo(out uint step, out uint stepCount);

    [PreserveSig]
    int VolumeStepUp(ref Guid context);

    [PreserveSig]
    int VolumeStepDown(ref Guid context);

    [PreserveSig]
    int QueryHardwareSupport(out uint hardwareSupportMask);

    [PreserveSig]
    int GetVolumeRange(
        out float volumeMin,
        out float volumeMax,
        out float volumeIncrement
    );
}
`;

export class WindowsAudio {
  private async runCoreAudio(command: string): Promise<string> {
    const script = `
$source = @'
${WINDOWS_AUDIO_SOURCE}
'@

Add-Type -TypeDefinition $source -ErrorAction Stop

${command}
`;

    const { stdout } = await promisifyExecFile("powershell", [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-Command",
      script,
    ]);

    return stdout.trim();
  }

  public async getAudioApplications(): Promise<
    { id: string; name: string; volume: number }[]
  > {
    try {
      const stdout = await this.runCoreAudio(`
[WindowsAudioCore]::GetSessions() |
    ConvertTo-Json -Depth 3 -Compress
`);

      if (!stdout) {
        return [];
      }

      const parsed: unknown = JSON.parse(stdout);

      const sessions: WindowsAudioSession[] = Array.isArray(parsed)
        ? (parsed as WindowsAudioSession[])
        : [parsed as WindowsAudioSession];

      const apps = new Map<
        number,
        {
          name: string;
          volumes: number[];
        }
      >();

      for (const session of sessions) {
        if (!session.ProcessId || session.ProcessId <= 0) {
          continue;
        }

        const existing = apps.get(session.ProcessId);

        if (existing) {
          existing.volumes.push(session.Volume);
        } else {
          apps.set(session.ProcessId, {
            name: session.Name || "Unknown",
            volumes: [session.Volume],
          });
        }
      }

      return Array.from(apps.entries()).map(([processId, app]) => ({
        id: encodeSinkIds([processId]),
        name: app.name,
        volume: Math.round(
          app.volumes.reduce((sum, volume) => sum + volume, 0) /
            app.volumes.length,
        ),
      }));
    } catch (error) {
      console.error("getAudioApplications failed:", error);
      return [];
    }
  }

  public async setAudioApplicationVolume(
    id: string,
    volumePercent: number,
  ): Promise<void> {
    if (
      !Number.isFinite(volumePercent) ||
      volumePercent < 0 ||
      volumePercent > MAX_VOLUME
    ) {
      throw new Error("Volume must be between 0 and 100");
    }

    const ids = decodeSinkIds(id);
    const processIds = ids.join(",");
    const level = volumePercent / MAX_VOLUME;

    await this.runCoreAudio(`
$pids = @(${processIds})
[WindowsAudioCore]::SetProcessVolume(
    [int[]]$pids,
    [float]${level}
)
`);
  }

  public async getMasterVolume(): Promise<number> {
    try {
      const stdout = await this.runCoreAudio(`
[WindowsAudioCore]::GetMasterVolume()
`);

      const volume = Number.parseFloat(stdout);

      if (Number.isFinite(volume)) {
        return Math.max(0, Math.min(MAX_VOLUME, Math.round(volume)));
      }

      throw new Error("Invalid master volume returned by Windows");
    } catch (error) {
      console.error("getMasterVolume failed:", error);
      throw new Error("Unable to read system volume");
    }
  }

  public async setMasterVolume(volumePercent: number): Promise<number> {
    if (
      !Number.isFinite(volumePercent) ||
      volumePercent < 0 ||
      volumePercent > MAX_VOLUME
    ) {
      throw new Error("Volume must be between 0 and 100");
    }

    const level = volumePercent / MAX_VOLUME;

    try {
      await this.runCoreAudio(`
[WindowsAudioCore]::SetMasterVolume([float]${level})
`);
    } catch (error) {
      console.error("setMasterVolume failed:", error);
      throw new Error("Unable to set system volume");
    }

    return this.getMasterVolume();
  }
}
