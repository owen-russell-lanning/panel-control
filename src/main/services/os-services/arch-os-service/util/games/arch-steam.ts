import type { FullscreenApp } from "../../../../../../shared/types/fullscreen-app";
import type { SteamGameInstall } from "../../../../../../shared/types/steam-game-install";
import * as fs from "node:fs/promises";
import { readText } from "../../../../../../shared/utils/fs.util";

const STEAM_APP_ID_PREFIXES = [
  "STEAM_COMPAT_APP_ID=",
  "SteamAppId=",
  "SteamGameId=",
];

const MANIFEST_FILENAME_REGEX = /^appmanifest_(\d+)\.acf$/i;
const LIBRARY_PATH_REGEX = /"path"\s+"((?:\\.|[^"]*)*)"/g;

const STEAM_PATH_SUFFIXES = [
  ".local/share/Steam",
  ".steam/root",
  ".steam/steam",
  ".var/app/com.valvesoftware.Steam/.local/share/Steam",
];

export class ArchSteam {
  public async getSteamGameInstalls(): Promise<SteamGameInstall[]> {
    const home = process.env.HOME ?? "/home";
    const steamPaths: string[] = [];
    if (process.env.STEAM_DIR) {
      steamPaths.push(process.env.STEAM_DIR);
    }
    for (const suffix of STEAM_PATH_SUFFIXES) {
      steamPaths.push(`${home}/${suffix}`);
    }

    const userIds = await this.getSteamUserIds(steamPaths);
    const installs: SteamGameInstall[] = [];
    const seen = new Set<string>();

    for (const userId of userIds) {
      for (const steamPath of steamPaths) {
        const steamApps = `${steamPath}/steamapps`;
        const libraryFolders: string[] = [];

        const libraryFoldersText = await readText(
          `${steamApps}/libraryfolders.vdf`
        );
        if (libraryFoldersText) {
          for (const match of libraryFoldersText.matchAll(
            LIBRARY_PATH_REGEX
          )) {
            libraryFolders.push(this.decodeVdfValue(match[1]));
          }
        }
        libraryFolders.push(steamApps);

        for (const library of libraryFolders) {
          let entries: string[];
          try {
            entries = await fs.readdir(library);
          } catch {
            continue;
          }
          for (const filename of entries) {
            if (!MANIFEST_FILENAME_REGEX.test(filename)) continue;
            const contents = await readText(`${library}/${filename}`);
            if (!contents) continue;

            const appIdStr =
              this.getVdfValue(contents, "appid") ??
              this.extractAppIdFromFilename(filename);
            if (!appIdStr) continue;

            const name = this.getVdfValue(contents, "name") ?? "";
            const installDirectory =
              this.getVdfValue(contents, "installdir") ?? "";
            if (this.isSteamRuntime(name)) continue;

            const installDirName =
              this.parseInstallDirectoryFromPath(installDirectory);
            if (!installDirName) continue;

            const installPath = `${library}/common/${installDirName}`;
            let isDirectory = false;
            try {
              isDirectory = (await fs.stat(installPath)).isDirectory();
            } catch {
              continue;
            }
            if (!isDirectory) continue;

            const userdataPath = `${steamPath}/userdata`;
            let hasUserdata = false;
            try {
              hasUserdata = (await fs.stat(userdataPath)).isDirectory();
            } catch {
              // no userdata directory for this steam installation
            }
            if (!hasUserdata) continue;

            let resolvedPath = installPath;
            try {
              resolvedPath = await fs.realpath(installPath);
            } catch {
              // fall back to the install path as-is
            }

            const key = `${appIdStr}:${userId}`;
            if (seen.has(key)) continue;
            seen.add(key);

            installs.push({
              path: resolvedPath,
              appId: appIdStr,
              name,
              steamUserId: userId,
            });
          }
        }
      }
    }

    return installs;
  }

  public async getRunningGame(): Promise<FullscreenApp | null> {
    const installs = await this.getSteamGameInstalls();
    const installsById = new Map(
      installs.map((install) => [install.appId, install])
    );

    let entries: string[];
    try {
      entries = await fs.readdir("/proc");
    } catch {
      return null;
    }

    for (const entry of entries) {
      const pid = Number(entry);
      if (!Number.isFinite(pid) || pid <= 0) continue;

      const processPath = `/proc/${pid}`;
      let executablePath: string;
      try {
        executablePath = await fs.readlink(`${processPath}/exe`);
      } catch {
        continue;
      }
      const executablePathWithoutDeleted = executablePath.replace(
        / \(deleted\)$/,
        ""
      );

      const pathMatch = installs.find((install) =>
        executablePathWithoutDeleted.startsWith(install.path)
      );

      let steamAppId: string | undefined;
      try {
        steamAppId = await this.readSteamAppId(processPath);
      } catch {
        // no environ
      }
      if (steamAppId && !installsById.has(steamAppId)) {
        steamAppId = undefined;
      }

      if (
        pathMatch &&
        steamAppId &&
        pathMatch.appId !== steamAppId
      ) {
        continue;
      }

      const install = pathMatch ?? installsById.get(steamAppId ?? "");
      if (!install) continue;

      let processName: string | undefined;
      if (pathMatch) {
        processName = executablePathWithoutDeleted.split("/").pop() ?? "";
      } else {
        processName = await this.gameExecutableProcessName(
          install.path,
          processPath,
          executablePathWithoutDeleted
        );
      }
      if (!processName) continue;

      return {
        processId: pid,
        processName,
        executablePath: executablePathWithoutDeleted,
        windowTitle: "",
        steamAppId: install.appId,
      };
    }

    return null;
  }

  public async readSteamAppId(
    processPath: string
  ): Promise<string | undefined> {
    let environ: Buffer;
    try {
      environ = await fs.readFile(`${processPath}/environ`);
    } catch {
      return undefined;
    }
    for (const entry of environ.toString("utf8").split("\0")) {
      const prefix = STEAM_APP_ID_PREFIXES.find((p) => entry.startsWith(p));
      if (!prefix) continue;
      const value = entry.slice(prefix.length);
      if (value.length > 0 && /^\d+$/.test(value)) {
        return value;
      }
    }
    return undefined;
  }

  private async getSteamUserIds(steamPaths: string[]): Promise<string[]> {
    const userIds = new Set<string>();
    for (const steamPath of steamPaths) {
      let entries: string[];
      try {
        entries = await fs.readdir(`${steamPath}/userdata`);
      } catch {
        continue;
      }
      for (const userId of entries) {
        if (userId.length > 0 && /^\d+$/.test(userId)) {
          userIds.add(userId);
        }
      }
    }
    return Array.from(userIds);
  }

  private getVdfValue(contents: string, key: string): string | undefined {
    const regex = new RegExp(
      `"${key}"\\s+"((?:\\\\.|[^"])*)*"`,
      "g"
    );
    const match = regex.exec(contents);
    if (!match) return undefined;
    return this.decodeVdfValue(match[1]);
  }

  private decodeVdfValue(value: string): string {
    return value.replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }

  private extractAppIdFromFilename(filename: string): string | undefined {
    const match = /^appmanifest_(\d+)\.acf$/i.exec(filename);
    return match ? match[1] : undefined;
  }

  private parseInstallDirectoryFromPath(
    installDirectory: string
  ): string | undefined {
    const parts = installDirectory.split("/");
    if (parts.length === 2 && parts[1].startsWith("SteamAppId_")) {
      return parts[1];
    }
    return installDirectory || undefined;
  }

  private isSteamRuntime(name: string): boolean {
    return /^(steam linux runtime|proton(?:\s|$)|steamworks common redistributables)/i.test(name);
  }

  private async gameExecutableProcessName(
    installPath: string,
    processPath: string,
    executablePath: string
  ): Promise<string | undefined> {
    const executable = executablePath.replace(/ \(deleted\)$/, "");
    if (executable.startsWith(installPath)) {
      return executable.split("/").pop() ?? undefined;
    }

    const processNames: string[] = [];
    try {
      const comm = await readText(`${processPath}/comm`);
      if (comm) processNames.push(comm);
    } catch {
      // ignore
    }
    try {
      const cmdline = await fs.readFile(`${processPath}/cmdline`);
      for (const argument of cmdline.toString("utf8").split("\0")) {
        if (argument) processNames.push(argument);
      }
    } catch {
      // ignore
    }

    const normalizedNames = processNames
      .map((name) => name.replace(/\\/g, "/"))
      .map((name) => name.split("/").pop() ?? "")
      .map((name) => name.toLowerCase())
      .filter((name) => name.length > 0);

    let installEntries: string[];
    try {
      installEntries = await fs.readdir(installPath);
    } catch {
      return undefined;
    }
    for (const entry of installEntries) {
      if (
        normalizedNames.includes(entry.toLowerCase()) &&
        (await fs.stat(`${installPath}/${entry}`)).isFile()
      ) {
        return entry;
      }
    }
    return undefined;
  }
}
