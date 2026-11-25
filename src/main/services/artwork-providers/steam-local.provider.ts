import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { execFileSync } from "child_process";
import * as winston from "winston";
import { GameArtworkProvider, GameArtworkUrls } from "../game-artwork-providers";

export class SteamLocalProvider implements GameArtworkProvider {
  public readonly name = "steam-local";

  private readonly steamGameIcons = new Map<string, string | undefined>();
  private readonly steamGameBackgrounds = new Map<string, string | undefined>();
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
    const [icon, hero] = await Promise.all([
      this.getSteamGameIconDataUrl(steamAppId),
      this.getSteamGameBackgroundDataUrl(steamAppId),
    ]);
    return { icon, hero };
  }

  private getSteamGameIconDataUrl(appId: string): string | undefined {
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

  private getSteamGameBackgroundDataUrl(appId: string): string | undefined {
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

  private getSteamGameArtworkDataUrl(
    appId: string,
    cache: Map<string, string | undefined>,
    preferredNames: string[],
    maxFileSize: number,
    includeOtherArtwork = false
  ): string | undefined {
    if (cache.has(appId)) {
      return cache.get(appId);
    }

    const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
    for (const steamPath of this.getSteamPaths()) {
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

  private getSteamPaths(): string[] {
    const paths = new Set<string>();
    const home = os.homedir();

    if (process.platform === "win32") {
      for (const environmentPath of [
        process.env["ProgramFiles(x86)"],
        process.env.ProgramFiles,
        process.env.LOCALAPPDATA,
      ]) {
        if (environmentPath) {
          paths.add(path.join(environmentPath, "Steam"));
        }
      }
      try {
        const output = execFileSync(
          "reg.exe",
          ["query", "HKCU\\Software\\Valve\\Steam", "/v", "SteamPath"],
          { encoding: "utf-8", timeout: 2000, stdio: ["ignore", "pipe", "ignore"] }
        );
        const installPath = /SteamPath\s+REG_SZ\s+(.+)/i.exec(output)?.[1]?.trim();
        if (installPath) {
          paths.add(installPath);
        }
      } catch {
        this.logger.debug("Steam install path was not found in the registry");
      }
    } else {
      for (const steamPath of [
        process.env.STEAM_DIR,
        path.join(home, ".steam", "steam"),
        path.join(home, ".steam", "root"),
        path.join(home, ".local", "share", "Steam"),
        path.join(
          home,
          ".var",
          "app",
          "com.valvesoftware.Steam",
          ".local",
          "share",
          "Steam"
        ),
      ]) {
        if (steamPath) {
          paths.add(steamPath);
        }
      }
    }

    return [...paths];
  }
}