import * as winston from "winston";
import { GameArtworkProvider, GameArtworkUrls } from "../game-artwork-providers";

export class SteamCdnProvider implements GameArtworkProvider {
  public readonly name = "steam-cdn";
  private readonly logger: winston.Logger;

  constructor(logger?: winston.Logger) {
    this.logger = logger ?? winston.createLogger();
  }

  public canProvide(_gameName: string, steamAppId?: string, _rawgApiKey?: string): boolean {
    return !!steamAppId;
  }

  public async getArtwork(
    _gameName: string,
    steamAppId?: string,
    _rawgApiKey?: string
  ): Promise<GameArtworkUrls> {
    if (!steamAppId) {
      return {};
    }
    const hero = await this.fetchSteamGameBackgroundArtwork(steamAppId);
    return { hero };
  }

  private async fetchSteamGameBackgroundArtwork(
    appId: string
  ): Promise<string | undefined> {
    const urls = [
      `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_hero.jpg`,
      `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_header.jpg`,
      `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/library_hero.jpg`,
      `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`,
    ];
    for (const url of urls) {
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) {
          continue;
        }
        const contentType = response.headers.get("content-type")?.split(";")[0];
        if (!contentType || !["image/jpeg", "image/png", "image/webp"].includes(contentType)) {
          continue;
        }
        const image = Buffer.from(await response.arrayBuffer());
        if (image.length === 0 || image.length > 8 * 1024 * 1024) {
          continue;
        }
        return `data:${contentType};base64,${image.toString("base64")}`;
      } catch (error) {
        this.logger.debug(
          `Unable to fetch Steam background artwork from ${url}: ${error}`
        );
      }
    }
    return undefined;
  }
}