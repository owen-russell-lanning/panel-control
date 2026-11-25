import * as winston from "winston";
import { GameArtworkProvider, GameArtworkUrls } from "../game-artwork-providers";

const RAWG_BASE_URL = "https://api.rawg.io/api";

export class RawgProvider implements GameArtworkProvider {
  public readonly name = "rawg";
  private readonly logger: winston.Logger;

  constructor(logger?: winston.Logger) {
    this.logger = logger ?? winston.createLogger();
  }

  public canProvide(_gameName: string, _steamAppId?: string, rawgApiKey?: string): boolean {
    return !!rawgApiKey;
  }

  public async getArtwork(gameName: string, _steamAppId?: string, rawgApiKey?: string): Promise<GameArtworkUrls> {
    const urls: GameArtworkUrls = {};
    if (!rawgApiKey) {
      this.logger.debug("RAWG API key not configured");
      return urls;
    }

    try {
      const url = `${RAWG_BASE_URL}/games?search=${encodeURIComponent(gameName)}&key=${rawgApiKey}`;

      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) {
        throw new Error(`RAWG search failed: ${response.status}`);
      }
      const data = await response.json();
      const game = data.results?.[0];
      if (!game) {
        throw new Error("No game found");
      }

      if (game.background_image) {
        urls.hero = game.background_image;
      }

      if (game.background_image_additional) {
        urls.grid = game.background_image_additional;
      }

      this.logger.debug(`Fetched artwork from RAWG for ${gameName}`);
    } catch (error) {
      this.logger.debug(`RAWG lookup failed for ${gameName}: ${error}`);
    }


    return urls;
  }
}