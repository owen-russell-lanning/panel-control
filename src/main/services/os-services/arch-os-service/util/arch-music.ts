import { MusicCommand, MusicTrack, PlaybackStatus } from "../../../../../shared/types/music-track";
import { collectStrings, getNumberProp, getObjectProp, getStringProp } from "../../../../../shared/utils";
import { promisifyExecFile } from "../../../../../shared/utils/process.util";

const MPRIS_OBJECT_PATH = "/org/mpris/MediaPlayer2";
const DBUS_PROPERTIES_INTERFACE = "org.freedesktop.DBus.Properties";
const MPRIS_PLAYER_INTERFACE = "org.mpris.MediaPlayer2.Player";
const MPRIS_ROOT_INTERFACE = "org.mpris.MediaPlayer2";
const MICROSECONDS_PER_SECOND = 1_000_000;

function busctlListArgs(): string[] {
  return ["--json=short", "--user", "list", "--acquired"];
}

function busctlPropertiesArgs(service: string, ...extraArgs: string[]): string[] {
  return [
    "--json=short",
    "--user",
    "call",
    service,
    MPRIS_OBJECT_PATH,
    DBUS_PROPERTIES_INTERFACE,
    ...extraArgs,
  ];
}

function busctlCallArgs(service: string, interfaceName: string, method: string): string[] {
  return ["--json=short", "--user", "call", service, MPRIS_OBJECT_PATH, interfaceName, method];
}

function unwrapBusctlValue(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map(unwrapBusctlValue);
  }
  const obj = value as Record<string, unknown>;
  if ("data" in obj) {
    return unwrapBusctlValue(obj["data"]);
  }
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj)) {
    result[key] = unwrapBusctlValue(val);
  }
  return result;
}

async function busctlListMprisServices(): Promise<string[]> {
  let output: string;
  try {
    const { stdout } = await promisifyExecFile("busctl", busctlListArgs());
    output = stdout.trim();
  } catch {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(output);
  } catch {
    return [];
  }

  const strings: string[] = [];
  collectStrings(parsed, strings);
  return strings.filter((name) => name.startsWith("org.mpris.MediaPlayer2."));
}

async function busctlGetProperties(
  service: string,
  ...extraArgs: string[]
): Promise<Record<string, unknown> | null> {
  let output: string;
  try {
    const { stdout } = await promisifyExecFile(
      "busctl",
      busctlPropertiesArgs(service, ...extraArgs)
    );
    output = stdout.trim();
  } catch {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(output);
  } catch {
    return null;
  }

  const unwrapped = unwrapBusctlValue(parsed);
  if (Array.isArray(unwrapped) && unwrapped.length > 0 && typeof unwrapped[0] === "object") {
    return unwrapped[0] as Record<string, unknown>;
  }
  if (unwrapped === null || typeof unwrapped !== "object" || Array.isArray(unwrapped)) {
    return null;
  }

  return unwrapped as Record<string, unknown>;
}

export class ArchMusic {
  public async getCurrentMusicTrack(): Promise<MusicTrack | null> {
    const services = await busctlListMprisServices();
    let pausedTrack: MusicTrack | null = null;

    for (const service of services) {
      const properties = await busctlGetProperties(
        service,
        "GetAll",
        "s",
        MPRIS_PLAYER_INTERFACE
      );
      if (!properties) continue;

      const status = getStringProp(properties, "PlaybackStatus");
      if (!status || !["Playing", "Paused", "Stopped"].includes(status)) continue;

      const metadata = getObjectProp(properties, "Metadata") ?? {};
      const title = getStringProp(metadata, "xesam:title");
      const artist = this.getArtist(metadata);
      if (!title && !artist) continue;

      const identity = await this.getIdentity(service);
      const lengthUs = getNumberProp(metadata, "mpris:length");
      const positionUs = getNumberProp(properties, "Position");

      const track: MusicTrack = {
        player:
          identity ??
          service.replace(/^org\.mpris\.MediaPlayer2\./, ""),
        playbackStatus: this.parsePlaybackStatus(status),
        title: title ?? "Unknown Title",
        artist: artist ?? "Unknown Artist",
      };

      const album = getStringProp(metadata, "xesam:album");
      if (album) track.album = album;
      const artUrl = getStringProp(metadata, "mpris:artUrl");
      if (artUrl) track.artUrl = artUrl;
      if (lengthUs !== undefined) track.lengthSeconds = Math.floor(lengthUs / MICROSECONDS_PER_SECOND);
      if (positionUs !== undefined)
        track.positionSeconds = Math.floor(positionUs / MICROSECONDS_PER_SECOND);

      if (status === "Playing") return track;
      if (status === "Paused" && !pausedTrack) pausedTrack = track;
    }

    return pausedTrack;
  }

  public async sendMusicCommand(
    command: MusicCommand,
    player?: string
  ): Promise<void> {
    const method =
      command === MusicCommand.PlayPause
        ? "PlayPause"
        : command === MusicCommand.Next
          ? "Next"
          : "Previous";

    const services = await busctlListMprisServices();

    let target: string | null = null;
    if (player) {
      target = services.find((s) => this.serviceMatchesPlayer(s, player)) ?? null;
    }

    if (!target) {
      for (const service of services) {
        const properties = await busctlGetProperties(
          service,
          "GetAll",
          "s",
          MPRIS_PLAYER_INTERFACE
        );
        const status = properties
          ? getStringProp(properties, "PlaybackStatus")
          : undefined;
        if (status === "Playing") {
          target = service;
          break;
        }
      }
      if (!target) {
        target = services[0] ?? null;
      }
    }

    if (!target) return;

    await promisifyExecFile("busctl", busctlCallArgs(target, MPRIS_PLAYER_INTERFACE, method));
  }

  private async getIdentity(service: string): Promise<string | undefined> {
    const properties = await busctlGetProperties(
      service,
      "Get",
      "ss",
      MPRIS_ROOT_INTERFACE,
      "Identity"
    );
    if (!properties) return undefined;

    const level1 = unwrapBusctlValue((properties as Record<string, unknown>)["data"]);
    if (!Array.isArray(level1) || level1.length === 0) return undefined;
    const first = level1[0];

    const unwrapped =
      typeof first === "object" && first !== null && !Array.isArray(first)
        ? unwrapBusctlValue((first as Record<string, unknown>)["data"])
        : first;

    return typeof unwrapped === "string" ? unwrapped : undefined;
  }

  private serviceMatchesPlayer(service: string, player: string): boolean {
    const stripped = service.startsWith("org.mpris.MediaPlayer2.")
      ? service.slice("org.mpris.MediaPlayer2.".length)
      : service;
    const p = player.toLowerCase();
    const s = stripped.toLowerCase();
    return s === p || s.startsWith(`${p}.`) || s.startsWith(`${p}-`);
  }

  private getArtist(metadata: Record<string, unknown>): string | undefined {
    const value = metadata["xesam:artist"];
    if (value === undefined || value === null) return undefined;

    if (typeof value === "string") return value;
    if (Array.isArray(value)) {
      const artists = value
        .map((item) => (typeof item === "string" ? item : undefined))
        .filter((item): item is string => item !== undefined);
      return artists.length > 0 ? artists.join(", ") : undefined;
    }
    return undefined;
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
