export interface FullscreenApp {
  processId: number;
  processName: string;
  executablePath: string;
  windowTitle: string;
  steamAppId?: string;
}

export interface SteamGame {
  appId: string;
  name: string;
}

export interface CurrentGame {
  app: FullscreenApp;
  steamGame: SteamGame | null;
}
