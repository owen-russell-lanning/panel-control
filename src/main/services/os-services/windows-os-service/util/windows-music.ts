
import type {
  MusicCommand,
  MusicTrack,
} from "../../../../../shared/types/music-track";
import { PlaybackStatus } from "../../../../../shared/types/music-track";
import { promisifyExecFile } from "../../../../../shared/utils/process.util";

export class WindowsMusic {
  public async getCurrentMusicTrack(): Promise<MusicTrack | null> {
    try {
      const script = `
        Add-Type -AssemblyName System.Runtime.WindowsRuntime

        $managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
        $propertiesType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType=WindowsRuntime]

        $asTaskGeneric = [System.WindowsRuntimeSystemExtensions].GetMethods() |
          Where-Object {
            $_.Name -eq 'AsTask' -and
            $_.IsGenericMethod -and
            $_.GetParameters().Count -eq 1 -and
            $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
          } |
          Select-Object -First 1

        function Await-WinRT($operation, $resultType) {
          $method = $asTaskGeneric.MakeGenericMethod($resultType)
          $task = $method.Invoke($null, @($operation))
          return $task.GetAwaiter().GetResult()
        }

        $manager = Await-WinRT ($managerType::RequestAsync()) $managerType
        $sessions = $manager.GetSessions()

        $results = @()

        foreach ($session in $sessions) {
          try {
            $properties = Await-WinRT ($session.TryGetMediaPropertiesAsync()) $propertiesType

            $playback = $session.GetPlaybackInfo()
            $timeline = $session.GetTimelineProperties()

            $status = switch ($playback.PlaybackStatus.ToString()) {
              'Playing' { 'Playing' }
              'Paused'  { 'Paused' }
              default   { 'Stopped' }
            }

            $title = $properties.Title
            $artist = $properties.Artist

            if ([string]::IsNullOrWhiteSpace($title) -and
                [string]::IsNullOrWhiteSpace($artist)) {
              continue
            }

            $position = $null
            $duration = $null

            if ($null -ne $timeline) {
              if ($null -ne $timeline.Position) {
                $position = [math]::Floor($timeline.Position.TotalSeconds)
              }

              if ($null -ne $timeline.EndTime) {
                $duration = [math]::Floor($timeline.EndTime.TotalSeconds)
              }
            }

            $results += [PSCustomObject]@{
              Player = $session.SourceAppUserModelId
              PlaybackStatus = $status
              Title = if ($title) { $title } else { 'Unknown Title' }
              Artist = if ($artist) { $artist } else { 'Unknown Artist' }
              Album = $properties.AlbumTitle
              ArtUrl = $null
              PositionSeconds = $position
              LengthSeconds = $duration
            }
          }
          catch {
            continue
          }
        }

        $selected = $results |
          Where-Object { $_.PlaybackStatus -eq 'Playing' } |
          Select-Object -First 1

        if (-not $selected) {
          $selected = $results |
            Where-Object { $_.PlaybackStatus -eq 'Paused' } |
            Select-Object -First 1
        }

        if ($selected) {
          $selected | ConvertTo-Json -Compress -Depth 3
        }
        else {
          'null'
        }
      `;

      const { stdout } = await promisifyExecFile("powershell", [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        script,
      ]);

      const output = stdout.trim();

      if (!output || output === "null") {
        return null;
      }

      const track = JSON.parse(output) as Record<string, unknown>;

      return {
        player: String(track.Player ?? "Unknown"),
        playbackStatus: this.parsePlaybackStatus(
          String(track.PlaybackStatus ?? "Stopped")
        ),
        title: String(track.Title ?? "Unknown Title"),
        artist: String(track.Artist ?? "Unknown Artist"),
        album: track.Album ? String(track.Album) : undefined,
        artUrl: track.ArtUrl ? String(track.ArtUrl) : undefined,
        positionSeconds: this.parseNumber(track.PositionSeconds),
        lengthSeconds: this.parseNumber(track.LengthSeconds),
      };
    } catch {
      return null;
    }
  }

  public async sendMusicCommand(
    command: MusicCommand,
    player?: string
  ): Promise<void> {
    const playerBase64 = Buffer.from(player ?? "", "utf8").toString("base64");

    const script = `
      Add-Type -AssemblyName System.Runtime.WindowsRuntime

      $managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]

      $asTaskGeneric = [System.WindowsRuntimeSystemExtensions].GetMethods() |
        Where-Object {
          $_.Name -eq 'AsTask' -and
          $_.IsGenericMethod -and
          $_.GetParameters().Count -eq 1 -and
          $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
        } |
        Select-Object -First 1

      function Await-WinRT($operation, $resultType) {
        $method = $asTaskGeneric.MakeGenericMethod($resultType)
        $task = $method.Invoke($null, @($operation))
        return $task.GetAwaiter().GetResult()
      }

      $manager = Await-WinRT ($managerType::RequestAsync()) $managerType
      $sessions = $manager.GetSessions()

      $player = [System.Text.Encoding]::UTF8.GetString(
        [System.Convert]::FromBase64String('${playerBase64}')
      )

      $target = $null

      if (-not [string]::IsNullOrWhiteSpace($player)) {
        $target = $sessions |
          Where-Object {
            $_.SourceAppUserModelId -like "*$player*"
          } |
          Select-Object -First 1
      }

      if (-not $target) {
        $target = $sessions |
          Where-Object {
            $_.GetPlaybackInfo().PlaybackStatus.ToString() -eq 'Playing'
          } |
          Select-Object -First 1
      }

      if (-not $target -and $sessions.Count -gt 0) {
        $target = $sessions[0]
      }

      if ($target) {
        $operation = switch ('${command}') {
          'playPause' { $target.TryTogglePlayPauseAsync() }
          'next'      { $target.TrySkipNextAsync() }
          'previous'  { $target.TrySkipPreviousAsync() }
        }

        if ($null -ne $operation) {
          [void](Await-WinRT $operation ([bool]))
        }
      }
    `;

    try {
      await promisifyExecFile("powershell", [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        script,
      ]);
    } catch {
      // Ignore errors - media session may not be available.
    }
  }

  private parseNumber(value: unknown): number | undefined {
    if (value === undefined || value === null) {
      return undefined;
    }

    const parsed = Number(value);

    return Number.isFinite(parsed) ? Math.floor(parsed) : undefined;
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
