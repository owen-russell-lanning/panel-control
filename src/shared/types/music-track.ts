export enum PlaybackStatus {
  Playing = "Playing",
  Paused = "Paused",
  Stopped = "Stopped",
}

export enum MusicCommand {
  PlayPause = "playPause",
  Next = "next",
  Previous = "previous",
}

export interface MusicTrack {
  player: string;
  playbackStatus: PlaybackStatus;
  title: string;
  artist: string;
  album?: string;
  artUrl?: string;
  positionSeconds?: number;
  lengthSeconds?: number;
}
