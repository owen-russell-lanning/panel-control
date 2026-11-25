export interface FullscreenApp {
  processId: number;
  processName: string;
  executablePath: string;
  windowTitle: string;
  steamAppId?: string;
  nickname?: string;
}

export interface SteamGame {
  appId: string;
  name: string;
  steamUserId?: string;
  steamUserName?: string;
  steamUserAvatar?: string;
  iconDataUrl?: string;
}

export interface InstalledSteamGame extends SteamGame {
  monitoringEnabled: boolean;
  monitoringConfigured: boolean;
  iconDataUrl?: string;
}

export interface MonitoringHelperStatus {
  name: string;
  installed: boolean;
}

export interface CurrentGame {
  app: FullscreenApp;
  steamGame: SteamGame | null;
  fps: number | null;
  frameTimeSamples: number[];
}
