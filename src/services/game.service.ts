import { execFileSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as winston from "winston";
import { BrowserWindow } from "electron";
import { CurrentGame, SteamGame } from "../types";
import { OsService } from "./os.service";

interface SteamInstall {
  path: string;
  appId: string;
  name: string;
}

export class GameService {
  private steamInstalls: SteamInstall[] | undefined;
  private steamInstallsExpiresAt = 0;

  constructor(
    private readonly osService: OsService,
    public readonly logger: winston.Logger
  ) {}

  public getCurrentGame(): CurrentGame | null {
    const app = this.osService.getFullscreenApp();
    if (app) {
      const steamGame = this.findSteamGame(app.executablePath, app.steamAppId);
      if (steamGame) {
        return { app, steamGame };
      }
    }

    const runningSteamGame =
      process.platform === "linux" ? this.findRunningSteamGame() : null;
    return runningSteamGame ?? (app ? { app, steamGame: null } : null);
  }

  public broadcast(): void {
    const currentGame = this.getCurrentGame();
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send("game:current", currentGame);
      }
    }
  }

  private findSteamGame(
    executablePath: string,
    steamAppId?: string
  ): SteamGame | null {
    const installs = this.getSteamInstalls();
    const appIdMatch = steamAppId
      ? installs.find((install) => install.appId === steamAppId)
      : undefined;
    if (appIdMatch) {
      return { appId: appIdMatch.appId, name: appIdMatch.name };
    }

    const normalizedExecutablePath = this.normalizePath(executablePath);
    const install = installs.find(({ path: installPath }) =>
      normalizedExecutablePath.startsWith(
        `${this.normalizePath(installPath)}${path.sep}`
      )
    );
    return install ? { appId: install.appId, name: install.name } : null;
  }

  private findRunningSteamGame(): CurrentGame | null {
    const installs = this.getSteamInstalls();
    if (installs.length === 0) {
      return null;
    }

    const installsById = new Map(
      installs.map((install) => [install.appId, install])
    );
    let appIdMatch: CurrentGame | null = null;
    let processIds: string[];
    try {
      processIds = fs.readdirSync("/proc");
    } catch (error) {
      this.logger.debug(`Unable to enumerate running processes: ${error}`);
      return null;
    }

    for (const processIdText of processIds) {
      if (!/^\d+$/.test(processIdText)) {
        continue;
      }
      const processPath = `/proc/${processIdText}`;
      let environment: string;
      try {
        environment = fs
          .readFileSync(path.join(processPath, "environ"))
          .toString("utf-8");
      } catch {
        continue;
      }

      const steamAppId = environment
        .split("\0")
        .map((entry) =>
          /^(?:STEAM_COMPAT_APP_ID|SteamAppId|SteamGameId)=(\d+)$/.exec(
            entry
          )?.[1]
        )
        .find((appId) => appId && installsById.has(appId));

      let executablePath: string;
      try {
        executablePath = fs.readlinkSync(path.join(processPath, "exe"));
      } catch {
        continue;
      }

      const pathMatch = this.findSteamGame(executablePath);
      if (pathMatch && steamAppId && pathMatch.appId !== steamAppId) {
        continue;
      }
      const install = pathMatch
        ? installsById.get(pathMatch.appId)
        : steamAppId
          ? installsById.get(steamAppId)
          : undefined;
      if (!install) {
        continue;
      }

      const currentGame: CurrentGame = {
        app: {
          processId: Number(processIdText),
          processName: path.basename(executablePath),
          executablePath,
          windowTitle: "",
          steamAppId: install.appId,
        },
        steamGame: { appId: install.appId, name: install.name },
      };
      if (pathMatch) {
        return currentGame;
      }
      appIdMatch ??= currentGame;
    }

    return appIdMatch;
  }

  private getSteamInstalls(): SteamInstall[] {
    if (this.steamInstalls && Date.now() < this.steamInstallsExpiresAt) {
      return this.steamInstalls;
    }

    const installs: SteamInstall[] = [];
    for (const steamPath of this.getSteamPaths()) {
      const libraries = new Set([steamPath]);
      const libraryFoldersPath = path.join(
        steamPath,
        "steamapps",
        "libraryfolders.vdf"
      );
      try {
        const libraryFolders = fs.readFileSync(libraryFoldersPath, "utf-8");
        for (const match of libraryFolders.matchAll(/"path"\s+"([^"]+)"/g)) {
          libraries.add(match[1].replace(/\\\\/g, "\\"));
        }
      } catch (error) {
        this.logger.debug(`Unable to read Steam library folders: ${error}`);
      }

      for (const library of libraries) {
        const steamAppsPath = path.join(library, "steamapps");
        let files: string[];
        try {
          files = fs.readdirSync(steamAppsPath);
        } catch {
          continue;
        }
        for (const file of files) {
          const match = /^appmanifest_(\d+)\.acf$/i.exec(file);
          if (!match) {
            continue;
          }
          try {
            const manifest = fs.readFileSync(
              path.join(steamAppsPath, file),
              "utf-8"
            );
            const appId = this.getVdfValue(manifest, "appid") ?? match[1];
            const name = this.getVdfValue(manifest, "name");
            const installDirectory = this.getVdfValue(manifest, "installdir");
            if (
              !name ||
              !installDirectory ||
              this.isSteamRuntime(name)
            ) {
              continue;
            }
            installs.push({
              path: path.join(
                steamAppsPath,
                "common",
                installDirectory
              ),
              appId,
              name,
            });
          } catch (error) {
            this.logger.debug(`Unable to read Steam app manifest ${file}: ${error}`);
          }
        }
      }
    }

    this.steamInstalls = installs;
    this.steamInstallsExpiresAt = Date.now() + 30_000;
    return installs;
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

  private getVdfValue(contents: string, key: string): string | undefined {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`"${escapedKey}"\\s+"((?:\\\\.|[^"])*)"`, "i")
      .exec(contents)?.[1]
      ?.replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\");
  }

  private isSteamRuntime(name: string): boolean {
    return /^(steam linux runtime|proton(?:\s|$)|steamworks common redistributables)/i.test(
      name
    );
  }

  private normalizePath(value: string): string {
    let normalized = path.resolve(value.replace(/ \(deleted\)$/, ""));
    try {
      normalized = fs.realpathSync.native(normalized);
    } catch {
      normalized = path.resolve(value.replace(/ \(deleted\)$/, ""));
    }
    return process.platform === "win32" ? normalized.toLowerCase() : normalized;
  }
}
