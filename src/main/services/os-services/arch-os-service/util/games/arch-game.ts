import type {
  FullscreenApp,
  MonitoringHelperStatus,
  SteamGame,
} from "../../../../../../shared/types/fullscreen-app";
import type { SteamGameInstall } from "../../../../../../shared/types/steam-game-install";
import { ArchSteam } from "./arch-steam";
import { ArchMiscGames } from "./arch-misc-games";
import * as winston from "winston";
import * as fs from "node:fs/promises";

export class ArchGame {
  private readonly steam: ArchSteam;
  private readonly miscGames: ArchMiscGames;

  public constructor(logger: winston.Logger) {
    this.steam = new ArchSteam();
    this.miscGames = new ArchMiscGames(logger);
  }

  public getMiscGameNames(): string[] {
    return this.miscGames.getMiscGameNames();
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
    const steamGame = await this.steam.getRunningGame(excludedGameIds);
    if (steamGame) {
      return steamGame;
    }
    
    const miscGames = await this.miscGames.getRunningGame();
    return miscGames;
  }

  public async getMonitoringHelperStatus(): Promise<MonitoringHelperStatus> {
    const candidates: string[] = [];

    const pathEnv = process.env.PATH ?? "";
    for (const dir of pathEnv.split(":")) {
      if (dir) {
        candidates.push(`${dir}/mangohud`);
      }
    }

    const home = process.env.HOME ?? "/home";
    candidates.push(
      "/usr/bin/mangohud",
      "/usr/local/bin/mangohud",
      `${home}/.local/bin/mangohud`
    );

    let installed = false;
    for (const candidate of candidates) {
      try {
        const stat = await fs.stat(candidate);
        if (stat.isFile() && (stat.mode & 0o111) !== 0) {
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

  public async setMiscGameMonitoringEnabled(
    gameName: string,
    enabled: boolean
  ): Promise<string | undefined> {
    await this.miscGames.setGameMonitoringEnabled(gameName, enabled);
    return undefined;
  }
}
