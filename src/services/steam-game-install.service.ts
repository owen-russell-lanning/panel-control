import { execFileSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as winston from "winston";
import { SteamGameInstall } from "../types";

export function getInstalledSteamGameInstalls(
  logger: winston.Logger
): SteamGameInstall[] {
  const installs: SteamGameInstall[] = [];
  for (const steamPath of getSteamPaths(logger)) {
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
      logger.debug(`Unable to read Steam library folders: ${error}`);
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
          const appId = getVdfValue(manifest, "appid") ?? match[1];
          const name = getVdfValue(manifest, "name");
          const installDirectory = getVdfValue(manifest, "installdir");
          if (!name || !installDirectory || isSteamRuntime(name)) {
            continue;
          }
          const installPath = path.join(
            steamAppsPath,
            "common",
            installDirectory
          );
          if (!fs.statSync(installPath).isDirectory()) {
            continue;
          }
          installs.push({ path: installPath, appId, name });
        } catch (error) {
          logger.debug(`Unable to read Steam app manifest ${file}: ${error}`);
        }
      }
    }
  }
  return Array.from(
    new Map(installs.map((install) => [install.appId, install])).values()
  );
}

function getSteamPaths(logger: winston.Logger): string[] {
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
      logger.debug("Steam install path was not found in the registry");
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

function getVdfValue(contents: string, key: string): string | undefined {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`"${escapedKey}"\\s+"((?:\\\\.|[^"])*)"`, "i")
    .exec(contents)?.[1]
    ?.replace(/\\"/g, '"')
    .replace(/\\\\/g, "\\");
}

function isSteamRuntime(name: string): boolean {
  return /^(steam linux runtime|proton(?:\s|$)|steamworks common redistributables)/i.test(
    name
  );
}
