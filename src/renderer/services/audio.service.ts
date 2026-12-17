import { AudioApplication } from "../../shared/types/audio-application";

export class AudioService {
  public async getMasterVolume(): Promise<number> {
    return window.panel?.system.getMasterVolume() ?? 0;
  }

  public async setMasterVolume(volumePercent: number): Promise<number> {
    return window.panel?.system.setMasterVolume(volumePercent) ?? volumePercent;
  }

  public async getAudioApplications(): Promise<AudioApplication[]> {
    return window.panel?.system.getAudioApplications() ?? [];
  }

  public async setAudioApplicationVolume(
    id: string,
    volumePercent: number
  ): Promise<void> {
    await window.panel?.system.setAudioApplicationVolume(id, volumePercent);
  }
}

export const audioService = new AudioService();
