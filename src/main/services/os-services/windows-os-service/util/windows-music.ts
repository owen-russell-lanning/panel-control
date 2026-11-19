import type { MusicCommand, MusicTrack } from "../../../../../shared/types/music-track";
import { PlaybackStatus } from "../../../../../shared/types/music-track";
import { promisifyExecFile } from "../../../../../shared/utils/process.util";

const MICROSECONDS_PER_SECOND = 1_000_000;

export class WindowsMusic {
  public async getCurrentMusicTrack(): Promise<MusicTrack | null> {
    try {
      const { stdout } = await promisifyExecFile("powershell", [
        "-NoProfile",
        "-Command",
        `
        Add-Type -AssemblyName System.Runtime.WindowsRuntime
        $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetGenericArguments().Count -eq 1 })[0]

        $mediaManager = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync() | $asTaskGeneric.MakeGenericMethod([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]).Invoke($null)
        $sessions = $mediaManager.Result.GetSessions()

        $results = @()
        foreach ($session in $sessions) {
          try {
            $props = $session.TryGetMediaPropertiesAsync() | $asTaskGeneric.MakeGenericMethod([Windows.Media.MediaProperties.MediaPlaybackItem]).Invoke($null)
            $props = $props.Result
            $playback = $session.GetPlaybackInfo()
            $timeline = $session.GetTimelineProperties()

            $status = switch ($playback.PlaybackStatus) {
              'Playing' { 'Playing' }
              'Paused' { 'Paused' }
              default { 'Stopped' }
            }

            if ($status -notin @('Playing', 'Paused', 'Stopped')) { continue }

            $title = $props.Title
            $artist = $props.Artist
            if (-not $title -and -not $artist) { continue }

            $player = $session.SourceAppUserModelId
            $duration = if ($props.Duration) { [math]::Floor($props.Duration.TotalSeconds) } else { $null }
            $position = if ($timeline.Position) { [math]::Floor($timeline.Position.TotalSeconds) } else { $null }
            $album = $props.AlbumTitle
            $artUrl = if ($props.Thumbnail) { $props.Thumbnail.Path } else { $null }

            $results += [PSCustomObject]@{
              Player = $player
              PlaybackStatus = $status
              Title = $title ?? "Unknown Title"
              Artist = $artist ?? "Unknown Artist"
              Album = $album
              ArtUrl = $artUrl
              PositionSeconds = $position
              LengthSeconds = $duration
            }
          } catch {}
        }

        $playing = $results | Where-Object { $_.PlaybackStatus -eq 'Playing' } | Select-Object -First 1
        if ($playing) { return $playing | ConvertTo-Json -Depth 3 }

        $paused = $results | Where-Object { $_.PlaybackStatus -eq 'Paused' } | Select-Object -First 1
        if ($paused) { return $paused | ConvertTo-Json -Depth 3 }

        return $null
        `,
      ]);

      if (!stdout.trim() || stdout.trim() === "null") return null;

      let track: Record<string, unknown>;
      try {
        track = JSON.parse(stdout);
      } catch {
        return null;
      }

      return {
        player: String(track.Player ?? "Unknown"),
        playbackStatus: this.parsePlaybackStatus(String(track.PlaybackStatus ?? "Stopped")),
        title: String(track.Title ?? "Unknown Title"),
        artist: String(track.Artist ?? "Unknown Artist"),
        album: track.Album ? String(track.Album) : undefined,
        artUrl: track.ArtUrl ? String(track.ArtUrl) : undefined,
        positionSeconds:
          track.PositionSeconds !== undefined &&
          track.PositionSeconds !== null &&
          Number.isFinite(Number(track.PositionSeconds))
            ? Math.floor(Number(track.PositionSeconds))
            : undefined,
        lengthSeconds:
          track.LengthSeconds !== undefined &&
          track.LengthSeconds !== null &&
          Number.isFinite(Number(track.LengthSeconds))
            ? Math.floor(Number(track.LengthSeconds))
            : undefined,
      };
    } catch {
      return null;
    }
  }

  public async sendMusicCommand(
    command: MusicCommand,
    player?: string
  ): Promise<void> {
    const method =
      command === "playPause"
        ? "PlayPause"
        : command === "next"
        ? "Next"
        : "Previous";

    try {
      await promisifyExecFile("powershell", [
        "-NoProfile",
        "-Command",
        `
        Add-Type -AssemblyName System.Runtime.WindowsRuntime
        $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetGenericArguments().Count -eq 1 })[0]

        $mediaManager = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync() | $asTaskGeneric.MakeGenericMethod([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]).Invoke($null)
        $sessions = $mediaManager.Result.GetSessions()

        $target = $null
        if ("${player}" -ne "") {
          $target = $sessions | Where-Object { $_.SourceAppUserModelId -like "*${player}*" } | Select-Object -First 1
        }
        if (-not $target) {
          $target = $sessions | Where-Object { $_.GetPlaybackInfo().PlaybackStatus -eq 'Playing' } | Select-Object -First 1
        }
        if (-not $target) {
          $target = $sessions[0]
        }
        if ($target) {
          $target.Try${method}Async() | $asTaskGeneric.MakeGenericMethod([Windows.Foundation.IAsyncAction]).Invoke($null)
        }
        `,
      ]);
    } catch {
      // Ignore errors - media session may not be available
    }
  }

  private parsePlaybackStatus(status: string): PlaybackStatus {
    switch (status.toLowerCase()) {
      case "playing":
        return PlaybackStatus.Playing;
      case "paused":
        return PlaybackStatus.Paused;
      default:
        return PlaybackStatus.Stopped;
    }
  }
}