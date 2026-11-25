import * as winston from "winston";
import { GameArtworkProvider, GameArtworkUrls } from "../game-artwork-providers";

const STEAM_GRID_DB_BASE_URL = "https://www.steamgriddb.com/api/v2";

export class SteamGridDbProvider implements GameArtworkProvider {
  public readonly name = "steamgriddb";
  private readonly logger: winston.Logger;

  constructor(logger?: winston.Logger) {
    this.logger = logger ?? winston.createLogger();
  }

  public canProvide(): boolean {
    return true;
  }

  public async getArtwork(gameName: string): Promise<GameArtworkUrls> {
    const urls: GameArtworkUrls = {};

    try {
      const searchResponse = await fetch(
        `${STEAM_GRID_DB_BASE_URL}/search/autocomplete/${encodeURIComponent(gameName)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!searchResponse.ok) {
        throw new Error(`Search failed: ${searchResponse.status}`);
      }
      const searchData = await searchResponse.json();
      const game = searchData.data?.[0];
      if (!game?.id) {
        throw new Error("No game found");
      }

      const gameId = game.id;

      const [gridsResponse, heroesResponse, logosResponse] = await Promise.all([
        fetch(`${STEAM_GRID_DB_BASE_URL}/grids/game/${gameId}`, {
          signal: AbortSignal.timeout(5000),
        }),
        fetch(`${STEAM_GRID_DB_BASE_URL}/heroes/game/${gameId}`, {
          signal: AbortSignal.timeout(5000),
        }),
        fetch(`${STEAM_GRID_DB_BASE_URL}/logos/game/${gameId}`, {
          signal: AbortSignal.timeout(5000),
        }),
      ]);

      if (gridsResponse.ok) {
        const gridsData = await gridsResponse.json();
        const grid = gridsData.data?.[0];
        if (grid?.url) {
          urls.grid = grid.url;
        }
      }

      if (heroesResponse.ok) {
        const heroesData = await heroesResponse.json();
        const hero = heroesData.data?.[0];
        if (hero?.url) {
          urls.hero = hero.url;
        }
      }

      if (logosResponse.ok) {
        const logosData = await logosResponse.json();
        const logo = logosData.data?.[0];
        if (logo?.url) {
          urls.logo = logo.url;
        }
      }

      if (urls.grid) {
        try {
          const response = await fetch(urls.grid, { signal: AbortSignal.timeout(5000) });
          if (response.ok) {
            const image = Buffer.from(await response.arrayBuffer());
            if (image.length > 0 && image.length < 512 * 1024) {
              const contentType = response.headers.get("content-type") ?? "image/jpeg";
              urls.icon = `data:${contentType};base64,${image.toString("base64")}`;
            }
          }
        } catch {
          // ignore
        }
      }

      this.logger.debug(`Fetched artwork from SteamGridDB for ${gameName}`);
    } catch (error) {
      this.logger.debug(`SteamGridDB lookup failed for ${gameName}: ${error}`);
    }

    return urls;
  }
}