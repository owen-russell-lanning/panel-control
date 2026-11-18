import { promisifyExecFile } from "../../../../../shared/utils/process.util";

const MAX_VOLUME = 100;

export class ArchAudio {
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
