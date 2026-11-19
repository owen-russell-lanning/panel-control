import { promisifyExecFile } from "../../../../../shared/utils/process.util";

const MAX_VOLUME = 100;
const SINKS_PREFIX = "sinks:";

function encodeSinkIds(ids: number[]): string {
  return `${SINKS_PREFIX}${ids.join(",")}`;
}

function decodeSinkIds(id: string): number[] {
  const parts = id.replace(/^sinks:/, "").split(",");
  const ids = parts.map((v) => parseInt(v, 10));
  if (ids.some((n) => isNaN(n) || n === 0)) {
    throw new Error("Invalid application volume request");
  }
  if (ids.length === 0 || ids.length > 100) {
    throw new Error("Invalid application volume request");
  }
  return ids;
}

export class WindowsAudio {
  public async getAudioApplications(): Promise<
    { id: string; name: string; volume: number }[]
  > {
    try {
      const { stdout } = await promisifyExecFile("powershell", [
        "-NoProfile",
        "-Command",
        `
        Get-AudioDevice -List | Where-Object {$_.Type -eq 'Playback'} | ForEach-Object {
          $device = $_
          Get-Process | Where-Object {$_.MainWindowHandle -ne 0} | ForEach-Object {
            try {
              $session = (Get-AudioSession -ProcessId $_.Id -ErrorAction SilentlyContinue)
              if ($session) {
                [PSCustomObject]@{
                  Id = $session.Id
                  Name = $_.ProcessName
                  Volume = [math]::Round($session.SimpleAudioVolume * 100)
                }
              }
            } catch {}
          }
        } | ConvertTo-Json -Depth 3
        `,
      ]);

      if (!stdout.trim()) return [];

      let sessions: Array<{ Id: number; Name: string; Volume: number }> = [];
      try {
        sessions = JSON.parse(stdout);
        if (!Array.isArray(sessions)) sessions = [sessions];
      } catch {
        return [];
      }

      const apps = new Map<
        string,
        { name: string; ids: number[]; volumes: number[] }
      >();

      for (const session of sessions) {
        if (!session.Id || !session.Name) continue;
        const key = `process:${session.Id}:${session.Name}`;
        const entry = apps.get(key) ?? {
          name: session.Name,
          ids: [],
          volumes: [],
        };
        entry.ids.push(session.Id);
        entry.volumes.push(session.Volume ?? 100);
        apps.set(key, entry);
      }

      return Array.from(apps.values()).map(({ name, ids, volumes }) => ({
        id: encodeSinkIds(ids),
        name,
        volume: Math.round(
          Math.max(
            0,
            Math.min(
              MAX_VOLUME,
              volumes.reduce((a, b) => a + b, 0) / volumes.length
            )
          )
        ),
      }));
    } catch {
      return [];
    }
  }

  public async setAudioApplicationVolume(
    id: string,
    volumePercent: number
  ): Promise<void> {
    if (volumePercent < 0 || volumePercent > MAX_VOLUME) {
      throw new Error("Volume must be between 0 and 100");
    }

    const ids = decodeSinkIds(id);

    for (const sessionId of ids) {
      await promisifyExecFile("powershell", [
        "-NoProfile",
        "-Command",
        `
        $session = Get-AudioSession -Id ${sessionId} -ErrorAction SilentlyContinue
        if ($session) {
          $session.SimpleAudioVolume = ${volumePercent / 100}
        }
        `,
      ]);
    }
  }

  public async getMasterVolume(): Promise<number> {
    try {
      const { stdout } = await promisifyExecFile("powershell", [
        "-NoProfile",
        "-Command",
        `
        $device = Get-AudioDevice -Playback
        [math]::Round($device.AudioVolume * 100)
        `,
      ]);

      const volume = parseInt(stdout.trim(), 10);
      if (Number.isFinite(volume)) {
        return Math.max(0, Math.min(MAX_VOLUME, volume));
      }
    } catch {
      // fallback
    }

    try {
      const { stdout } = await promisifyExecFile("nircmd", [
        "getsysvolume",
        "default_playback",
      ]);
      const volume = parseInt(stdout.trim(), 10);
      if (Number.isFinite(volume)) {
        return Math.round(Math.max(0, Math.min(MAX_VOLUME, volume / 65535 * 100)));
      }
    } catch {
      // nircmd not available
    }

    throw new Error("Unable to read system volume");
  }

  public async setMasterVolume(volumePercent: number): Promise<number> {
    if (volumePercent < 0 || volumePercent > MAX_VOLUME) {
      throw new Error("Volume must be between 0 and 100");
    }

    try {
      await promisifyExecFile("powershell", [
        "-NoProfile",
        "-Command",
        `
        $device = Get-AudioDevice -Playback
        $device.AudioVolume = ${volumePercent / 100}
        `,
      ]);
    } catch {
      try {
        const level = Math.round((volumePercent / 100) * 65535);
        await promisifyExecFile("nircmd", [
          "setsysvolume",
          level.toString(),
          "default_playback",
        ]);
      } catch {
        throw new Error("Unable to set system volume");
      }
    }

    return this.getMasterVolume();
  }
}