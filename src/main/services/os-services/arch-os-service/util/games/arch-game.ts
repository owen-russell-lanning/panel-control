import type { FullscreenApp } from "../../../../../../shared/types/fullscreen-app";
import type { SteamGameInstall } from "../../../../../../shared/types/steam-game-install";
import { ArchSteam } from "./arch-steam";

export class ArchGame {
  private readonly steam: ArchSteam;

  public constructor() {
    this.steam = new ArchSteam();
  }

  public async getSteamGameInstalls(): Promise<SteamGameInstall[]> {
    return this.steam.getSteamGameInstalls();
  }

  public async getRunningGame(): Promise<FullscreenApp | null> {
    return this.steam.getRunningGame();
  }
}
