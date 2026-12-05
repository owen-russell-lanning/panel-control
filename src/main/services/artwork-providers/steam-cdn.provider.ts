import * as winston from "winston";
import { GameArtworkProvider, GameArtworkUrls } from "../game-artwork-providers";

const STEAMCDN_BASE = "https://shared.akamai.steamstatic.com";
const STEAMCDN_CDN = "https://cdn.akamai.steamstatic.com";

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

    const urls: GameArtworkUrls = {};

    const heroUrl = await this.fetchSteamGameBackgroundArtwork(steamAppId);
    if (heroUrl) {
      urls.hero = heroUrl;
    }

    const iconUrl = await this.fetchSteamGameIconArtwork(steamAppId);
    if (iconUrl) {
      urls.icon = iconUrl;
    }

    return urls;
  }

  private async fetchSteamGameBackgroundArtwork(
    appId: string
  ): Promise<string | undefined> {
    const heroUrlPatterns = [
      `${STEAMCDN_BASE}/store_item_assets/steam/apps/${appId}/library_hero.jpg`,
      `${STEAMCDN_BASE}/store_item_assets/steam/apps/${appId}/library_header.jpg`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/library_hero.jpg`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/header.jpg`,
      `${STEAMCDN_BASE}/steam/apps/${appId}/library_hero.jpg`,
      `${STEAMCDN_BASE}/steam/apps/${appId}/library_header.jpg`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/library_hero.jpg`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/header.jpg`,
      `${STEAMCDN_BASE}/steam/apps/${appId}/library_hero.png`,
      `${STEAMCDN_BASE}/steam/apps/${appId}/library_header.png`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/library_hero.png`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/header.png`,
      `${STEAMCDN_BASE}/steam/apps/${appId}/library_hero_2x.jpg`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/library_hero_2x.jpg`,
    ];

    for (const url of heroUrlPatterns) {
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(5000),
          // Add referer to mimic browser behavior
          headers: {
            "Referer": "https://store.steampower.com/",
          },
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

    // If no hero found via CDN, try Steam Local provider as fallback
    // This will be handled by the artwork service trying subsequent providers
    return undefined;
  }

  private async fetchSteamGameIconArtwork(
    appId: string
  ): Promise<string | undefined> {
    const iconUrls = [
      // Library icons (600x900)
      `${STEAMCDN_BASE}/store_item_assets/steam/apps/${appId}/library_600x900.jpg`,
      `${STEAMCDN_BASE}/store_item_assets/steam/apps/${appId}/library_600x900.png`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/library_600x900.jpg`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/library_600x900.png`,
      // Header icons
      `${STEAMCDN_BASE}/store_item_assets/steam/apps/${appId}/header.jpg`,
      `${STEAMCDN_BASE}/store_item_assets/steam/apps/${appId}/header.png`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/header.jpg`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/header.png`,
      // App ID variants
      `${STEAMCDN_BASE}/steam/apps/${appId}/library_600x900.jpg`,
      `${STEAMCDN_BASE}/steam/apps/${appId}/library_600x900.png`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/library_600x900.jpg`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/library_600x900.png`,
      // Small icon variants
      `${STEAMCDN_BASE}/steam/apps/${appId}/icon.jpg`,
      `${STEAMCDN_BASE}/steam/apps/${appId}/icon.png`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/icon.jpg`,
      `${STEAMCDN_CDN}/steam/apps/${appId}/icon.png`,
    ];

    for (const url of iconUrls) {
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(5000),
          headers: {
            "Referer": "https://store.steampower.com/",
          },
        });

        if (!response.ok) {
          continue;
        }

        const contentType = response.headers.get("content-type")?.split(";")[0];
        if (!contentType || !["image/jpeg", "image/png", "image/webp"].includes(contentType)) {
          continue;
        }

        const image = Buffer.from(await response.arrayBuffer());
        if (image.length === 0 || image.length > 2 * 1024 * 1024) {
          continue;
        }

        return `data:${contentType};base64,${image.toString("base64")}`;
      } catch (error) {
        this.logger.debug(
          `Unable to fetch Steam icon from ${url}: ${error}`
        );
      }
    }

    return undefined;
  }
}