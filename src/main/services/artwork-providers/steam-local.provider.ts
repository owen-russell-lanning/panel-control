import * as fs from "fs";
import * as path from "path";
import * as winston from "winston";
import { GameArtworkProvider, GameArtworkUrls } from "../game-artwork-providers";

export class SteamLocalProvider implements GameArtworkProvider {
  public readonly name = "steam-local";

  private readonly steamGameIcons = new Map<string, string | undefined>();
  private readonly steamGameBackgrounds = new Map<string, string | undefined>();
  private readonly logger: winston.Logger;
  private readonly steamPaths: Promise<string[]>;

  constructor(
    steamPaths: string[] | Promise<string[]>,
    logger?: winston.Logger
  ) {
    this.steamPaths = Promise.resolve(steamPaths);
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
    const [icon, hero] = await Promise.all([
      this.getSteamGameIconDataUrl(steamAppId),
      this.getSteamGameBackgroundDataUrl(steamAppId),
    ]);
    return { icon, hero };
  }

  private getSteamGameIconDataUrl(appId: string): Promise<string | undefined> {
    const preferredNames = [
      "library_600x900.jpg",
      "library_600x900.png",
      "header.jpg",
      "header.png",
      `${appId}_library_600x900.jpg`,
      `${appId}_library_600x900.png`,
      `${appId}_icon.jpg`,
      `${appId}_icon.png`,
      `${appId}p.jpg`,
      `${appId}p.png`,
      `${appId}_header.jpg`,
      `${appId}_header.png`,
      `${appId}.jpg`,
      `${appId}.png`,
    ];
    return this.getSteamGameArtworkDataUrl(
      appId,
      this.steamGameIcons,
      preferredNames,
      512 * 1024
    );
  }

  private getSteamGameBackgroundDataUrl(
    appId: string
  ): Promise<string | undefined> {
    const preferredNames = [
      "library_hero.jpg",
      "library_hero.png",
      "library_hero.webp",
      `${appId}_library_hero.jpg`,
      `${appId}_library_hero.png`,
      "hero.jpg",
      "hero.png",
      "library_header.jpg",
      "library_header.png",
      "header.jpg",
      "header.png",
      `${appId}_header.jpg`,
      `${appId}_header.png`,
    ];
    return this.getSteamGameArtworkDataUrl(
      appId,
      this.steamGameBackgrounds,
      preferredNames,
      8 * 1024 * 1024,
      true
    );
  }

  private async getSteamGameArtworkDataUrl(
    appId: string,
    cache: Map<string, string | undefined>,
    preferredNames: string[],
    maxFileSize: number,
    includeOtherArtwork = false
  ): Promise<string | undefined> {
    if (cache.has(appId)) {
      return cache.get(appId);
    }

    const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
    for (const steamPath of await this.steamPaths) {
      const libraryCachePath = path.join(
        steamPath,
        "appcache",
        "librarycache"
      );
      const gameCachePath = path.join(libraryCachePath, appId);
      let cachedNames: string[] = [];
      try {
        cachedNames = fs
          .readdirSync(gameCachePath, { withFileTypes: true })
          .filter(
            (entry) =>
              entry.isFile() &&
              imageExtensions.has(path.extname(entry.name).toLowerCase()) &&
              !entry.name.toLowerCase().includes("blur")
          )
          .map((entry) => entry.name);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
          this.logger.debug(
            `Unable to read game artwork cache ${gameCachePath}: ${error}`
          );
        }
      }

      const gridPaths: string[] = [];
      try {
        const userDataPath = path.join(steamPath, "userdata");
        for (const user of fs.readdirSync(userDataPath, {
          withFileTypes: true,
        })) {
          if (!user.isDirectory() || !/^\d+$/.test(user.name)) {
            continue;
          }
          const gridPath = path.join(
            userDataPath,
            user.name,
            "config",
            "grid"
          );
          gridPaths.push(
            ...preferredNames.map((name) => path.join(gridPath, name))
          );
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
          this.logger.debug(
            `Unable to read Steam user artwork directories in ${steamPath}: ${error}`
          );
        }
      }

      const candidates = [
        ...preferredNames.map((name) => path.join(gameCachePath, name)),
        ...cachedNames
          .filter(
            (name) =>
              !preferredNames.includes(name) &&
              (!includeOtherArtwork || /hero|header/i.test(name))
          )
          .map((name) => path.join(gameCachePath, name)),
        ...preferredNames.map((name) => path.join(libraryCachePath, name)),
        ...gridPaths,
      ];
      for (const iconPath of candidates) {
        try {
          const stats = fs.statSync(iconPath);
          if (!stats.isFile() || stats.size > maxFileSize) {
            continue;
          }
          const icon = fs.readFileSync(iconPath);
          const extension = path.extname(iconPath).toLowerCase();
          const contentType =
            extension === ".png"
              ? "image/png"
              : extension === ".webp"
                ? "image/webp"
                : "image/jpeg";
          const iconDataUrl = `data:${contentType};base64,${icon.toString("base64")}`;
          cache.set(appId, iconDataUrl);
          return iconDataUrl;
        } catch {
          continue;
        }
      }
    }
    cache.set(appId, undefined);
    return undefined;
  }
}