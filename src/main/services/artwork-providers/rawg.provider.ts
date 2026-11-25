import * as winston from "winston";
import { GameArtworkProvider, GameArtworkUrls } from "../game-artwork-providers";

const RAWG_BASE_URL = "https://api.rawg.io/api";

export class RawgProvider implements GameArtworkProvider {
  public readonly name = "rawg";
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
      const apiKey = process.env.RAWG_API_KEY;
      const url = `${RAWG_BASE_URL}/games?search=${encodeURIComponent(gameName)}${apiKey ? `&key=${apiKey}` : ""}`;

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