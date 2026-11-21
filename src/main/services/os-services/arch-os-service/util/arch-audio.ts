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

export class ArchAudio {
  public async getAudioApplications(): Promise<
    { id: string; name: string; volume: number }[]
  > {
    const { stdout } = await promisifyExecFile("pactl", [
      "list",
      "sink-inputs",
    ]);

    const applications = new Map<
      string,
      { name: string; ids: number[]; volumes: number[] }
    >();

    const blocks = stdout
      .split("Sink Input #")
      .slice(1)
      .map((block) => `Sink Input #${block}`);

    for (const block of blocks) {
      const idMatch = /^Sink Input #(\d+)/m.exec(block);
      if (!idMatch) continue;
      const inputId = parseInt(idMatch[1], 10);

      let name: string | undefined;

      const nameMatch = /application\.name\s*=\s*("(?:\\.|[^"])*")/.exec(block);
      if (nameMatch) {
        try {
          name = JSON.parse(nameMatch[1]);
        } catch {
          name = nameMatch[1].replace(/^"|"$/g, "");
        }
      }

      if (!name) {
        const mediaNameMatch = /media\.name\s*=\s*("(?:\\.|[^"])*")/.exec(block);
        if (mediaNameMatch) {
          try {
            name = JSON.parse(mediaNameMatch[1]);
          } catch {
            name = mediaNameMatch[1].replace(/^"|"$/g, "");
          }
        }
      }

      if (!name) {
        const binaryMatch = /application\.process\.binary\s*=\s*("(?:\\.|[^"])*")/.exec(block);
        if (binaryMatch) {
          try {
            name = JSON.parse(binaryMatch[1]);
          } catch {
            name = binaryMatch[1].replace(/^"|"$/g, "");
          }
        }
      }

      if (!name) {
        const nodeNameMatch = /node\.name\s*=\s*("(?:\\.|[^"])*")/.exec(block);
        if (nodeNameMatch) {
          try {
            name = JSON.parse(nodeNameMatch[1]);
          } catch {
            name = nodeNameMatch[1].replace(/^"|"$/g, "");
          }
        }
      }

      if (!name) {
        name = "Unknown";
      }

      const volumeMatch = /Volume:.*?(\d+(?:\.\d+)?)%/s.exec(block);
      const volume = volumeMatch ? parseFloat(volumeMatch[1]) : 100;

      const processMatch = /application\.process\.id\s*=\s*"?(\d+)"?/.exec(block);
      const processId = processMatch ? parseInt(processMatch[1], 10) : undefined;

      const key = processId
        ? `process:${processId}:${name}`
        : `input:${inputId}`;

      const entry = applications.get(key) ?? {
        name,
        ids: [],
        volumes: [],
      };
      entry.ids.push(inputId);
      entry.volumes.push(volume);
      applications.set(key, entry);
    }

    return Array.from(applications.values()).map(({ name, ids, volumes }) => ({
      id: encodeSinkIds(ids),
      name,
      volume: Math.round(
        Math.max(0, Math.min(MAX_VOLUME, volumes.reduce((a, b) => a + b, 0) / volumes.length))
      ),
    }));
  }

  public async setAudioApplicationVolume(
    id: string,
    volumePercent: number
  ): Promise<void> {
    if (volumePercent < 0 || volumePercent > MAX_VOLUME) {
      throw new Error("Volume must be between 0 and 100");
    }

    const ids = decodeSinkIds(id);

    for (const sinkId of ids) {
      await promisifyExecFile("pactl", [
        "set-sink-input-volume",
        sinkId.toString(),
        `${volumePercent}%`,
      ]);
    }
  }

  public async getMasterVolume(): Promise<number> {
    try {
      const { stdout } = await promisifyExecFile("wpctl", [
        "get-volume",
        "@DEFAULT_AUDIO_SINK@",
      ]);
      const match = /Volume:\s*([\d.]+)/.exec(stdout);
      if (match) {
        const volume = Number(match[1]);
        if (Number.isFinite(volume)) {
          return Math.round(Math.max(0, Math.min(MAX_VOLUME, volume * MAX_VOLUME)));
        }
      }
    } catch {
    }

    const { stdout } = await promisifyExecFile("pactl", [
      "get-sink-volume",
      "@DEFAULT_SINK@",
    ]);
    const match = /(\d+(?:\.\d+)?)%/.exec(stdout);
    if (match) {
      const volume = Number(match[1]);
      if (Number.isFinite(volume)) {
        return Math.round(Math.max(0, Math.min(MAX_VOLUME, volume)));
      }
    }
    throw new Error("Unable to read system volume");
  }

  public async setMasterVolume(volumePercent: number): Promise<number> {
    if (volumePercent < 0 || volumePercent > MAX_VOLUME) {
      throw new Error("Volume must be between 0 and 100");
    }

    const value = (volumePercent / MAX_VOLUME).toFixed(2);

    try {
      await promisifyExecFile("wpctl", [
        "set-volume",
        "@DEFAULT_AUDIO_SINK@",
        value,
      ]);
    } catch {
      await promisifyExecFile("pactl", [
        "set-sink-volume",
        "@DEFAULT_SINK@",
        `${volumePercent}%`,
      ]);
    }

    return this.getMasterVolume();
  }
}
