
import type { MusicCommand, MusicTrack } from "../../../../../shared/types/music-track";
import { PlaybackStatus } from "../../../../../shared/types/music-track";
import { promisifyExecFile } from "../../../../../shared/utils/process.util";

export class WindowsMusic {
  private artworkTrackKey: string | undefined;
  private artworkUrl: string | undefined;
  private artworkLookup:
    | {
        key: string;
        promise: Promise<string | undefined>;
      }
    | undefined;

  public async getCurrentMusicTrack(): Promise<MusicTrack | null> {
    try {
      const script = `
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
$mediaPropertiesType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType=WindowsRuntime]

$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object {
        $_.Name -eq 'AsTask' -and
        $_.GetParameters().Count -eq 1 -and
        $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
    } |
    Select-Object -First 1)

function Await-WinRT($operation, $resultType) {
    $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($operation))
    $task.Wait(-1) | Out-Null
    return $task.Result
}

try {
    $manager = Await-WinRT ($managerType::RequestAsync()) $managerType

    if ($null -eq $manager) {
        return
    }

    $sessions = $manager.GetSessions()

    if ($null -eq $sessions -or $sessions.Count -eq 0) {
        return
    }

    $session = $null

    foreach ($candidate in $sessions) {
        $playbackInfo = $candidate.GetPlaybackInfo()

        if ($playbackInfo.PlaybackStatus.ToString() -eq "Playing") {
            $session = $candidate
            break
        }
    }

    if ($null -eq $session) {
        foreach ($candidate in $sessions) {
            $playbackInfo = $candidate.GetPlaybackInfo()

            if ($playbackInfo.PlaybackStatus.ToString() -eq "Paused") {
                $session = $candidate
                break
            }
        }
    }

    if ($null -eq $session) {
        return
    }

    $playbackInfo = $session.GetPlaybackInfo()

    $properties = Await-WinRT (
        $session.TryGetMediaPropertiesAsync()
    ) $mediaPropertiesType

    if ($null -eq $properties) {
        return
    }

    $timeline = $session.GetTimelineProperties()

    $result = @{
        Player = $session.SourceAppUserModelId
        PlaybackStatus = $playbackInfo.PlaybackStatus.ToString()
        Title = $properties.Title
        Artist = $properties.Artist
        Album = $properties.AlbumTitle
        PositionSeconds = $timeline.Position.TotalSeconds
        LengthSeconds = $timeline.EndTime.TotalSeconds
    }

    ConvertTo-Json -InputObject $result -Compress -Depth 4
}
catch {
    exit 1
}
`;

      const { stdout } = await promisifyExecFile("powershell.exe", [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        script,
      ]);

      if (!stdout.trim()) {
        return null;
      }

      const data = JSON.parse(stdout.trim());

      const artworkKey = JSON.stringify([
        data.Player,
        data.Title,
        data.Artist,
        data.Album,
      ]);

      const artUrl = await this.getArtworkForTrack(artworkKey);

      return {
        player: data.Player,
        playbackStatus: this.parsePlaybackStatus(data.PlaybackStatus),
        title: data.Title ?? "",
        artist: data.Artist ?? "",
        album: data.Album || undefined,
        artUrl,
        positionSeconds: data.PositionSeconds ?? undefined,
        lengthSeconds: data.LengthSeconds ?? undefined,
      };
    } catch (error) {
      console.error("[WindowsMusic] Failed to get current music track:", error);
      return null;
    }
  }

  private async getArtworkForTrack(
    trackKey: string,
  ): Promise<string | undefined> {
    if (this.artworkLookup?.key === trackKey) {
      return this.artworkLookup.promise;
    }

    if (this.artworkTrackKey === trackKey) {
      return this.artworkUrl;
    }

    this.artworkTrackKey = trackKey;
    this.artworkUrl = undefined;

    const promise = this.getAlbumArt()
      .then((artUrl) => {
        if (this.artworkTrackKey === trackKey) {
          this.artworkUrl = artUrl;
        }

        return artUrl;
      })
      .catch(() => undefined)
      .finally(() => {
        if (this.artworkLookup?.key === trackKey) {
          this.artworkLookup = undefined;
        }
      });

    this.artworkLookup = {
      key: trackKey,
      promise,
    };

    return promise;
  }

  private async getAlbumArt(): Promise<string | undefined> {
    const script = `
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
$mediaPropertiesType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType=WindowsRuntime]
$streamType = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType=WindowsRuntime]

$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object {
        $_.Name -eq 'AsTask' -and
        $_.GetParameters().Count -eq 1 -and
        $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
    } |
    Select-Object -First 1)

function Await-WinRT($operation, $resultType) {
    $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($operation))
    $task.Wait(-1) | Out-Null
    return $task.Result
}

try {
    $manager = Await-WinRT ($managerType::RequestAsync()) $managerType
    $session = $manager.GetCurrentSession()

    if ($null -eq $session) {
        return
    }

    $properties = Await-WinRT (
        $session.TryGetMediaPropertiesAsync()
    ) $mediaPropertiesType

    if ($null -eq $properties -or $null -eq $properties.Thumbnail) {
        return
    }

    $rawStream = Await-WinRT (
        $properties.Thumbnail.OpenReadAsync()
    ) $streamType

    if ($null -eq $rawStream) {
        return
    }

    $asStreamMethod = ([System.IO.WindowsRuntimeStreamExtensions].GetMethods() |
        Where-Object {
            $_.Name -eq 'AsStreamForRead' -and
            $_.GetParameters().Count -eq 1
        } |
        Select-Object -First 1)

    if ($null -eq $asStreamMethod) {
        return
    }

    $netStream = $asStreamMethod.Invoke($null, @($rawStream))
    $memoryStream = New-Object System.IO.MemoryStream

    try {
        $netStream.CopyTo($memoryStream)
        $bytes = $memoryStream.ToArray()

        if ($bytes.Length -eq 0) {
            return
        }

        $mimeType = "image/jpeg"

        if (
            $bytes.Length -ge 8 -and
            $bytes[0] -eq 137 -and
            $bytes[1] -eq 80 -and
            $bytes[2] -eq 78 -and
            $bytes[3] -eq 71
        ) {
            $mimeType = "image/png"
        }
        elseif (
            $bytes.Length -ge 3 -and
            $bytes[0] -eq 255 -and
            $bytes[1] -eq 216 -and
            $bytes[2] -eq 255
        ) {
            $mimeType = "image/jpeg"
        }
        elseif (
            $bytes.Length -ge 6 -and
            [System.Text.Encoding]::ASCII.GetString($bytes, 0, 3) -eq "GIF"
        ) {
            $mimeType = "image/gif"
        }
        elseif (
            $bytes.Length -ge 12 -and
            [System.Text.Encoding]::ASCII.GetString($bytes, 0, 4) -eq "RIFF" -and
            [System.Text.Encoding]::ASCII.GetString($bytes, 8, 4) -eq "WEBP"
        ) {
            $mimeType = "image/webp"
        }

        $base64 = [Convert]::ToBase64String($bytes)
        "data:$mimeType;base64,$base64"
    }
    finally {
        $netStream.Dispose()
        $memoryStream.Dispose()
    }
}
catch {
    return
}
`;

    try {
      const { stdout } = await promisifyExecFile("powershell.exe", [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        script,
      ]);

      const artUrl = stdout.trim();

      return artUrl.startsWith("data:image/") ? artUrl : undefined;
    } catch {
      return undefined;
    }
  }

  public async sendMusicCommand(
    command: MusicCommand,
    player?: string,
  ): Promise<void> {
    try {
      const encodedPlayer = player
        ? Buffer.from(player, "utf8").toString("base64")
        : "";

      const script = `
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]

$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() |
    Where-Object {
        $_.Name -eq 'AsTask' -and
        $_.GetParameters().Count -eq 1 -and
        $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
    } |
    Select-Object -First 1)

function Await-WinRT($operation, $resultType) {
    $task = $asTask.MakeGenericMethod($resultType).Invoke($null, @($operation))
    $task.Wait(-1) | Out-Null
    return $task.Result
}

$manager = Await-WinRT ($managerType::RequestAsync()) $managerType
$sessions = $manager.GetSessions()

$player = [System.Text.Encoding]::UTF8.GetString(
    [Convert]::FromBase64String("${encodedPlayer}")
)

$session = $null

if ($player) {
    foreach ($candidate in $sessions) {
        if ($candidate.SourceAppUserModelId -eq $player) {
            $session = $candidate
            break
        }
    }
}

if ($null -eq $session) {
    $session = $manager.GetCurrentSession()
}

if ($null -eq $session) {
    exit 0
}

switch ("${command}") {
    "playPause" {
        Await-WinRT ($session.TryTogglePlayPauseAsync()) ([bool]) | Out-Null
    }
    "next" {
        Await-WinRT ($session.TrySkipNextAsync()) ([bool]) | Out-Null
    }
    "previous" {
        Await-WinRT ($session.TrySkipPreviousAsync()) ([bool]) | Out-Null
    }
}
`;

      await promisifyExecFile("powershell.exe", [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        script,
      ]);
    } catch (error) {
      console.error("[WindowsMusic] Failed to send music command:", error);
    }
  }

  private parsePlaybackStatus(status: string): PlaybackStatus {
    switch (status) {
      case "Playing":
        return PlaybackStatus.Playing;

      case "Paused":
        return PlaybackStatus.Paused;

      default:
        return PlaybackStatus.Stopped;
    }
  }
}
