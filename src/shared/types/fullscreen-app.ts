export interface FullscreenApp {
  processId: number;
  processName: string;
  executablePath: string;
  windowTitle: string;
  steamAppId?: string;
  nickname?: string;
  launchOptionsFile?: string;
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
  excluded: boolean;
  iconDataUrl?: string;
}

export interface MonitoringHelperStatus {
  name: string;
  installed: boolean;
}

export interface MiscGame {
  id: string;
  name: string;
  monitoringEnabled: boolean;
}

export interface CurrentGame {
  app: FullscreenApp;
  steamGame: SteamGame | null;
  fps: number | null;
  frameTimeSamples: number[];
}
