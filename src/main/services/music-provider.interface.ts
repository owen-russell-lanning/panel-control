import { MusicTrack, PlaybackStatus } from "../../shared/types/music-track";

export interface MusicProvider {
  readonly id: string;
  readonly displayName: string;

  isConfigured(): boolean;
  getArtistImage(artistName: string): Promise<string | null>;
  getCurrentTrack?(): Promise<MusicTrack | null>;
  sendCommand?(command: string, player?: string): Promise<void>;
  isPlayer(playerName: string | undefined): boolean;
  icon: string;
}

export interface MusicProviderContext {
  settings: {
    getSettings(): {
      spotifyClientId?: string;
      spotifyClientSecret?: string;
    };
  };
  logger: {
    info(message: string): void;
    warn(message: string): void;
  };
}
