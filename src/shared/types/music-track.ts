export interface MusicTrack {
  player: string;
  playbackStatus: "Playing" | "Paused" | "Stopped";
  title: string;
  artist: string;
  album?: string;
  artUrl?: string;
  positionSeconds?: number;
  lengthSeconds?: number;
}
