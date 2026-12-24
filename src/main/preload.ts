import { contextBridge, ipcRenderer } from "electron";
import {
  ApplicationSettings,
  AppMetrics,
  AudioApplication,
  CurrentGame,
  DiskInfo,
  DisplayInfo,
  GpuInfo,
  InstalledSteamGame,
  Layout,
  MiscGame,
  MonitoringHelperStatus,
  MusicCommand,
  MusicTrack,
  OsUIConstants,
  SteamGame,
  SystemMetrics,
} from "../shared/types";

const api = {
  platform: process.platform,
  os: {
    getUIConstants: (): Promise<OsUIConstants> =>
      ipcRenderer.invoke("os:ui-constants:get"),
  },
  log: (level: string, ...args: unknown[]): void => {
    void ipcRenderer.invoke("log", level, ...args);
  },
  versions: {
    electron: process.versions.electron,
    node: process.versions.node,
    chrome: process.versions.chrome,
  },
  settings: {
    get: (): Promise<ApplicationSettings> => ipcRenderer.invoke("settings:get"),
    save: (settings: ApplicationSettings): Promise<ApplicationSettings> =>
      ipcRenderer.invoke("settings:save", settings),
  },
  display: {
    list: (): Promise<DisplayInfo[]> => ipcRenderer.invoke("display:list"),
  },
  window: {
    collapse: (): Promise<void> => ipcRenderer.invoke("window:collapse"),
    setInputFocus: (focus: boolean): Promise<void> =>
      ipcRenderer.invoke("window:set-focusable", focus),
  },
  desktopBackground: {
    get: (): Promise<string | null> =>
      ipcRenderer.invoke("desktop-background:get"),
  },
  themeBackground: {
    get: (): Promise<string | null> =>
      ipcRenderer.invoke("theme-background:get"),
    select: (): Promise<string | null> =>
      ipcRenderer.invoke("theme-background:select"),
    clear: (): Promise<void> =>
      ipcRenderer.invoke("theme-background:clear"),
  },
  system: {
    getDisks: (): Promise<DiskInfo[]> => ipcRenderer.invoke("system:disks"),
    getGpus: (): Promise<GpuInfo[]> => ipcRenderer.invoke("system:gpus"),
    getMetrics: (): Promise<SystemMetrics> =>
      ipcRenderer.invoke("system:metrics:get"),
    getMasterVolume: (): Promise<number> =>
      ipcRenderer.invoke("system:volume:get"),
    setMasterVolume: (volumePercent: number): Promise<number> =>
      ipcRenderer.invoke("system:volume:set", volumePercent),
    getAudioApplications: (): Promise<AudioApplication[]> =>
      ipcRenderer.invoke("system:audio-applications:get"),
    setAudioApplicationVolume: (
      id: string,
      volumePercent: number
    ): Promise<void> =>
      ipcRenderer.invoke(
        "system:audio-application-volume:set",
        id,
        volumePercent
      ),
    onMetrics: (callback: (metrics: SystemMetrics) => void): (() => void) => {
      const listener = (_event: Electron.IpcRendererEvent, metrics: SystemMetrics) =>
        callback(metrics);
      ipcRenderer.on("system:metrics", listener);
      return () => ipcRenderer.removeListener("system:metrics", listener);
    },
  },
  app: {
    getMetrics: (): Promise<AppMetrics> =>
      ipcRenderer.invoke("app:metrics:get"),
    onMetrics: (callback: (metrics: AppMetrics) => void): (() => void) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        metrics: AppMetrics
      ) => callback(metrics);
      ipcRenderer.on("app:metrics", listener);
      return () => ipcRenderer.removeListener("app:metrics", listener);
    },
  },
  game: {
    listSteamGames: (): Promise<InstalledSteamGame[]> =>
      ipcRenderer.invoke("game:steam:list"),
    getMonitoringHelperStatus: (): Promise<MonitoringHelperStatus> =>
      ipcRenderer.invoke("game:monitoring-helper:get"),
    setMonitoringEnabled: (
      game: SteamGame,
      enabled: boolean
    ): Promise<InstalledSteamGame[]> =>
      ipcRenderer.invoke("game:monitoring-enabled:set", game, enabled),
    setExcluded: (
      game: SteamGame,
      excluded: boolean
    ): Promise<InstalledSteamGame[]> =>
      ipcRenderer.invoke("game:excluded:set", game, excluded),
    listMiscGames: (): Promise<MiscGame[]> =>
      ipcRenderer.invoke("game:misc:list"),
    setMiscGameMonitoringEnabled: (
      id: string,
      enabled: boolean
    ): Promise<MiscGame[]> =>
      ipcRenderer.invoke("game:misc-monitoring-enabled:set", id, enabled),
    getCurrent: (): Promise<CurrentGame | null> =>
      ipcRenderer.invoke("game:current:get"),
    getBackgroundArtwork: (appId: string): Promise<string | undefined> =>
      ipcRenderer.invoke("game:background-artwork:get", appId),
    clearArtworkCache: (): Promise<void> =>
      ipcRenderer.invoke("game:artwork-cache:clear"),
    onCurrent: (callback: (game: CurrentGame | null) => void): (() => void) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        game: CurrentGame | null
      ) => callback(game);
      ipcRenderer.on("game:current", listener);
      return () => ipcRenderer.removeListener("game:current", listener);
    },
  },
  music: {
    getCurrent: (): Promise<MusicTrack | null> =>
      ipcRenderer.invoke("music:current:get"),
    sendCommand: (
      command: MusicCommand,
      player?: string
    ): Promise<void> => ipcRenderer.invoke("music:command", command, player),
    onCurrent: (callback: (track: MusicTrack | null) => void): (() => void) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        track: MusicTrack | null
      ) => callback(track);
      ipcRenderer.on("music:current", listener);
      return () => ipcRenderer.removeListener("music:current", listener);
    },
  },
  discordMic: {
    getState: (): Promise<{ muted: boolean; deafened: boolean } | undefined> =>
      ipcRenderer.invoke("discord-mic:state:get"),
    getStatus: (): Promise<boolean> =>
      ipcRenderer.invoke("discord-mic:status:get"),
    getCurrentCall: (): Promise<
      { channelName: string; participantCount?: number } | null | undefined
    > => ipcRenderer.invoke("discord-mic:call:get"),
    openAuthorizationDialog: (): Promise<void> =>
      ipcRenderer.invoke("discord-mic:auth-window:open"),
    toggle: (): Promise<boolean> => ipcRenderer.invoke("discord-mic:toggle"),
    toggleDeafen: (): Promise<boolean> =>
      ipcRenderer.invoke("discord-mic:deafen:toggle"),
    disconnect: (): Promise<void> =>
      ipcRenderer.invoke("discord-mic:disconnect"),
  },
  steam: {
    getApiKey: (): Promise<string | null> =>
      ipcRenderer.invoke("steam:api-key:get"),
    setApiKey: (apiKey: string | null): Promise<string | null> =>
      ipcRenderer.invoke("steam:api-key:set", apiKey),
    openDialog: (): Promise<string | null> =>
      ipcRenderer.invoke("steam:dialog:open"),
  },
  rawg: {
    getApiKey: (): Promise<string | null> =>
      ipcRenderer.invoke("rawg:api-key:get"),
    setApiKey: (apiKey: string | null): Promise<string | null> =>
      ipcRenderer.invoke("rawg:api-key:set", apiKey),
    openDialog: (): Promise<string | null> =>
      ipcRenderer.invoke("rawg:dialog:open"),
  },
  steamDialog: {
    save: (apiKey: string | null): Promise<string | null> =>
      ipcRenderer.invoke("steam:dialog:save", apiKey),
    close: (): void => ipcRenderer.send("steam:dialog:close"),
  },
  rawgDialog: {
    save: (apiKey: string | null): Promise<string | null> =>
      ipcRenderer.invoke("rawg:dialog:save", apiKey),
    close: (): void => ipcRenderer.send("rawg:dialog:close"),
  },
  spotify: {
    getClientId: (): Promise<string | null> =>
      ipcRenderer.invoke("spotify:client-id:get"),
    setClientId: (clientId: string | null): Promise<string | null> =>
      ipcRenderer.invoke("spotify:client-id:set", clientId),
    getClientSecret: (): Promise<string | null> =>
      ipcRenderer.invoke("spotify:client-secret:get"),
    setClientSecret: (clientSecret: string | null): Promise<string | null> =>
      ipcRenderer.invoke("spotify:client-secret:set", clientSecret),
    openDialog: (): Promise<{ clientId: string | null; clientSecret: string | null } | null> =>
      ipcRenderer.invoke("spotify:dialog:open"),
    getArtistImage: (artistName: string): Promise<string | null> =>
      ipcRenderer.invoke("spotify:artist-image:get", artistName),
  },
  musicProviders: {
    getArtistImage: (providerId: string, artistName: string): Promise<string | null> =>
      ipcRenderer.invoke("music-provider:artist-image:get", providerId, artistName),
    isPlayer: (providerId: string, playerName: string | undefined): Promise<boolean> =>
      ipcRenderer.invoke("music-provider:is-player", providerId, playerName),
    getConfiguredProviders: (): Promise<Array<{ id: string; displayName: string; icon: string; configured: boolean }>> =>
      ipcRenderer.invoke("music-provider:configured"),
  },
  spotifyDialog: {
    save: (clientId: string | null, clientSecret: string | null): Promise<{ clientId: string | null; clientSecret: string | null }> =>
      ipcRenderer.invoke("spotify:dialog:save", clientId, clientSecret),
    close: (): void => ipcRenderer.send("spotify:dialog:close"),
  },
  poll: {
    setActiveSegmentTypes: (types: string[]): Promise<void> =>
      ipcRenderer.invoke("poll:active-segment-types", types),
  },
  layout: {
    list: (): Promise<Layout[]> => ipcRenderer.invoke("layout:list"),
    get: (id: string): Promise<Layout | undefined> =>
      ipcRenderer.invoke("layout:get", id),
    save: (layout: Layout): Promise<Layout> =>
      ipcRenderer.invoke("layout:save", layout),
    delete: (id: string): Promise<void> =>
      ipcRenderer.invoke("layout:delete", id),
  },
};

export type PanelApi = typeof api;

contextBridge.exposeInMainWorld("panel", api);
