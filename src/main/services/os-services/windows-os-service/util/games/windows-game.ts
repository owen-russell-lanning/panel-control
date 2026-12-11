import type {
  FullscreenApp,
  MonitoringHelperStatus,
  SteamGame,
} from "../../../../../../shared/types/fullscreen-app";
import type { SteamGameInstall } from "../../../../../../shared/types/steam-game-install";
import * as fs from "node:fs/promises";
import { WindowsSteam } from "./windows-steam";
import { WindowsMiscGames } from "./windows-misc-games";

export class WindowsGame {
  private readonly steam: WindowsSteam;
  private readonly miscGames: WindowsMiscGames;

  public constructor() {
    this.steam = new WindowsSteam();
    this.miscGames = new WindowsMiscGames();
  }

  public async getSteamGameInstalls(): Promise<SteamGameInstall[]> {
    return this.steam.getSteamGameInstalls();
  }

  public async getSteamPaths(): Promise<string[]> {
    return this.steam.getSteamPaths();
  }

  public async getGamesWithMonitoringInstalled(
    games: SteamGame[]
  ): Promise<SteamGame[]> {
    return this.steam.getGamesWithMonitoringInstalled(games);
  }

  public async getRunningGame(
    excludedGameIds?: string[]
  ): Promise<FullscreenApp | null> {
    // First check Steam games
    const steamGame = await this.steam.getRunningGame(excludedGameIds);
    if (steamGame) {
      return steamGame;
    }

    // Fall back to misc games (non-Steam games)
    const miscGame = await this.miscGames.getRunningGame();
    return miscGame;
  }

  public async getMonitoringHelperStatus(): Promise<MonitoringHelperStatus> {
    const pathEnv = process.env.PATH ?? "";
    const candidates: string[] = [];
    for (const dir of pathEnv.split(";")) {
      if (dir) {
        candidates.push(`${dir}/mangohud.exe`);
      }
    }

    candidates.push(
      "C:/Program Files/MangoHud/mangohud.exe",
      "C:/Program Files (x86)/MangoHud/mangohud.exe"
    );

    let installed = false;
    for (const candidate of candidates) {
      try {
        const stat = await fs.stat(candidate);
        if (stat.isFile()) {
          installed = true;
          break;
        }
      } catch {
        // skip missing files
      }
    }

    return { name: "MangoHud", installed };
  }

  public async setGameMonitoring(
    game: SteamGame,
    enabled: boolean
  ): Promise<string | undefined> {
    return this.steam.setGameMonitoring(game, enabled);
  }
}