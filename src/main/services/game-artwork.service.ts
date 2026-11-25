import { GameArtworkUrls, GameArtworkProvider } from "./game-artwork-providers";
import { DEFAULT_PROVIDERS } from "./artwork-providers";
import * as winston from "winston";

export class GameArtworkService {
  private readonly logger: winston.Logger;
  private readonly providers: GameArtworkProvider[];
  private readonly artworkCache = new Map<string, GameArtworkUrls>();
  private readonly getRawgApiKey: () => string | undefined;

  constructor(
    logger?: winston.Logger,
    providers: GameArtworkProvider[] = DEFAULT_PROVIDERS,
    getRawgApiKey?: () => string | undefined
  ) {
    this.logger = logger ?? winston.createLogger();
    this.getRawgApiKey = getRawgApiKey ?? (() => process.env.RAWG_API_KEY);
    this.providers = providers.map((p) => {
      const providerLogger = this.logger.child({ provider: p.name });
      return this.createLoggingWrapper(p, providerLogger);
    });
  }

  private createLoggingWrapper(
    provider: GameArtworkProvider,
    logger: winston.Logger
  ): GameArtworkProvider {
    const getRawgApiKey = this.getRawgApiKey;
    return {
      name: provider.name,
      canProvide: (gameName: string, steamAppId?: string, rawgApiKey?: string) =>
        provider.canProvide(gameName, steamAppId, rawgApiKey ?? getRawgApiKey()),
      async getArtwork(gameName: string, steamAppId?: string, rawgApiKey?: string) {
        logger.debug(`Getting artwork for ${gameName}${steamAppId ? ` (${steamAppId})` : ""}`);
        const result = await provider.getArtwork(gameName, steamAppId, rawgApiKey ?? getRawgApiKey());
        const hasArtwork = !!(result.icon || result.hero || result.logo || result.grid);
        logger.debug(`Artwork result for ${gameName}: ${hasArtwork ? "found" : "none"}`);
        return result;
      },
    };
  }

  async getGameArtwork(
    gameName: string,
    steamAppId?: string
  ): Promise<GameArtworkUrls> {
    const cacheKey = steamAppId ?? gameName.toLowerCase();

    const cached = this.artworkCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    for (const provider of this.providers) {
      if (!provider.canProvide(gameName, steamAppId)) {
        continue;
      }
      const artwork = await provider.getArtwork(gameName, steamAppId);
      if (artwork.icon || artwork.hero || artwork.logo || artwork.grid) {
        this.artworkCache.set(cacheKey, artwork);
        return artwork;
      }
    }

    this.artworkCache.set(cacheKey, {});
    return {};
  }

  public clearCache(): void {
    this.artworkCache.clear();
    this.logger.info("Artwork cache cleared");
  }
}