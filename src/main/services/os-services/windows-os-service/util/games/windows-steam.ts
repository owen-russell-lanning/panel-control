import type { FullscreenApp } from "../../../../../../shared/types/fullscreen-app";
import type { SteamGame } from "../../../../../../shared/types/fullscreen-app";
import type { SteamGameInstall } from "../../../../../../shared/types/steam-game-install";
import * as fs from "node:fs/promises";
import { readText } from "../../../../../../shared/utils/fs.util";
import { promisifyExecFile } from "../../../../../../shared/utils/process.util";
import {
  extractAppIdFromFilename,
  parseInstallDirectoryFromPath,
} from "../../../util/steam.util";
import { VdfNode, VdfParser } from "../../../util/vdf-parser";

const STEAM_APP_ID_PREFIXES = [
  "STEAM_COMPAT_APP_ID=",
  "SteamAppId=",
  "SteamGameId=",
];

const MANIFEST_FILENAME_REGEX = /^appmanifest_(\d+)\.acf$/i;
const LIBRARY_PATH_REGEX = /"path"\s+"((?:\\.|[^"]*)*)"/g;

const STEAM_PATH_SUFFIXES = [
  "AppData/Local/Steam",
  "Program Files (x86)/Steam",
  "Program Files/Steam",
];

const vdfParser = new VdfParser();

export class WindowsSteam {
  public async getSteamGameInstalls(): Promise<SteamGameInstall[]> {
    const steamPaths = await this.getSteamPaths();
    const installs: SteamGameInstall[] = [];
    const seen = new Set<string>();

    for (const steamPath of steamPaths) {
      const steamApps = `${steamPath}/steamapps`;
      const libraryFolders: string[] = [];

      const libraryFoldersText = await readText(
        `${steamApps}/libraryfolders.vdf`
      );
      if (libraryFoldersText) {
        for (const match of libraryFoldersText.matchAll(LIBRARY_PATH_REGEX)) {
          libraryFolders.push(vdfParser.decodeValue(match[1]));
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
            extractAppIdFromFilename(filename);
          if (!appIdStr) continue;

          const name = this.getVdfValue(contents, "name") ?? "";
          const installDirectory =
            this.getVdfValue(contents, "installdir") ?? "";
          if (this.isSteamRuntime(name)) continue;

          const installDirName =
            parseInstallDirectoryFromPath(installDirectory);
          if (!installDirName) continue;

          const installPath = `${library}/common/${installDirName}`;
          let isDirectory = false;
          try {
            isDirectory = (await fs.stat(installPath)).isDirectory();
          } catch {
            continue;
          }
          if (!isDirectory) continue;

          const resolvedPath = await fs.realpath(installPath).catch(() => installPath);

          const key = `${appIdStr}:${steamPath}`;
          if (seen.has(key)) continue;
          seen.add(key);

          installs.push({
            path: resolvedPath,
            appId: appIdStr,
            name,
          });
        }
      }
    }

    return installs;
  }

  public async getGamesWithMonitoringInstalled(
    games: SteamGame[]
  ): Promise<SteamGame[]> {
    const steamPaths = await this.getSteamPaths();
    const monitored: SteamGame[] = [];

    for (const game of games) {
      try {
        const configPath = await this.getSteamUserConfigPath(
          steamPaths,
          game.steamUserId
        );
        const contents = await readText(configPath);
        if (!contents) continue;
        const root = vdfParser.parse(contents);
        const launchOptions = vdfParser.findValue(root, [
          "UserLocalConfigStore",
          "Software",
          "Valve",
          "Steam",
          "apps",
          game.appId,
          "LaunchOptions",
        ]);
        if (launchOptions && this.isPanelControlManagedCommand(launchOptions)) {
          monitored.push(game);
        }
      } catch {
        // skip games we can't inspect
      }
    }

    return monitored;
  }

  public async getRunningGame(): Promise<FullscreenApp | null> {
    const installs = await this.getSteamGameInstalls();
    const installsById = new Map(
      installs.map((install) => [install.appId, install])
    );

    try {
      const { stdout } = await promisifyExecFile("wmic", [
        "process",
        "get",
        "ProcessId,ExecutablePath,CommandLine",
        "/format:csv",
      ]);

      const lines = stdout.trim().split("\n");
      if (lines.length < 2) return null;

      const headers = lines[0].split(",");
      const pidIndex = headers.indexOf("ProcessId");
      const pathIndex = headers.indexOf("ExecutablePath");
      const cmdIndex = headers.indexOf("CommandLine");

      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(",");
        if (values.length <= Math.max(pidIndex, pathIndex, cmdIndex)) continue;

        const pid = parseInt(values[pidIndex]?.trim() ?? "0", 10);
        const executablePath = values[pathIndex]?.trim().replace(/\\/g, "/") ?? "";
        const cmdLine = values[cmdIndex]?.trim() ?? "";

        if (!pid || !executablePath) continue;

        const executablePathWithoutDeleted = executablePath.replace(
          / \(deleted\)$/,
          ""
        );

        const pathMatch = installs.find((install) =>
          executablePathWithoutDeleted.startsWith(install.path)
        );

        let steamAppId: string | undefined;
        const envMatch = cmdLine.match(/SteamAppId=(\d+)/);
        if (envMatch) {
          steamAppId = envMatch[1];
        }

        if (steamAppId && !installsById.has(steamAppId)) {
          steamAppId = undefined;
        }

        if (pathMatch && steamAppId && pathMatch.appId !== steamAppId) {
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
            executablePathWithoutDeleted,
            cmdLine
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
    } catch {
      return null;
    }

    return null;
  }

  public async setGameMonitoring(
    game: SteamGame,
    enabled: boolean
  ): Promise<string | undefined> {
    const data = await this.getGameLaunchOptionsData(game);
    if (!data) {
      throw new Error(`Unable to read Steam config for ${game.appId}`);
    }

    const currentOptions = data.optionsNode?.value ?? "";
    const isEnabled = this.isGameMonitoringEnabledFromOptions(currentOptions);
    const trailingOptions = this.stripMangohudPrefix(currentOptions);
    const originalOptions = isEnabled ? trailingOptions : currentOptions;

    let updatedOptions: string;
    if (enabled) {
      if (isEnabled) {
        updatedOptions = currentOptions;
      } else {
        let trailing = trailingOptions.replace(/^%command%/, "").trimStart();
        if (trailing.length === 0) {
          updatedOptions = `%command%`;
        } else {
          updatedOptions = `%command% ${trailing}`;
        }
      }
    } else {
      updatedOptions = trailingOptions;
    }

    let updatedContents: string;

    if (
      data.optionsNode &&
      data.optionsNode.valueStart !== undefined &&
      data.optionsNode.valueEnd !== undefined
    ) {
      updatedContents = vdfParser.replaceValue(
        data.contents,
        data.optionsNode,
        updatedOptions
      );
    } else {
      updatedContents = vdfParser.insertLaunchOptions(
        data.contents,
        data.root,
        game.appId,
        updatedOptions
      );
    }

    const tempPath = `${data.configPath}.vdf.${process.pid}.tmp`;
    await fs.writeFile(tempPath, updatedContents);
    await fs.rename(tempPath, data.configPath);

    return originalOptions.length > 0 ? originalOptions : undefined;
  }

  private async getGameLaunchOptionsData(game: SteamGame): Promise<{
    contents: string;
    root: VdfNode[];
    optionsNode: VdfNode | undefined;
    configPath: string;
  } | null> {
    const steamPaths = await this.getSteamPaths();
    const configPath = await this.getSteamUserConfigPath(
      steamPaths,
      game.steamUserId
    );
    const contents = await readText(configPath);
    if (!contents) return null;

    const root = vdfParser.parse(contents);
    const appPath = [
      "UserLocalConfigStore",
      "Software",
      "Valve",
      "Steam",
      "apps",
      game.appId,
    ];
    const appNode = vdfParser.findNode(root, appPath);
    const optionsNode = appNode?.children?.find(
      (child) => child.key.toLowerCase() === "launchoptions"
    );
    return { contents, root, optionsNode, configPath };
  }

  private async getGameLaunchOptions(game: SteamGame): Promise<string> {
    const data = await this.getGameLaunchOptionsData(game);
    return data?.optionsNode?.value ?? "";
  }

  private stripMangohudPrefix(options: string): string {
    return options
      .replace(
        /^(?:MANGOHUD_CONFIG=\S+\s+)?mangohud\s+%command%(?:\s+|$)/i,
        ""
      )
      .trimStart();
  }

  public async getSteamPaths(): Promise<string[]> {
    const steamPaths: string[] = [];
    if (process.env.STEAM_DIR) {
      steamPaths.push(process.env.STEAM_DIR);
    }
    for (const suffix of STEAM_PATH_SUFFIXES) {
      const expanded = process.env[suffix.split("/")[0].toUpperCase().replace("-", "_")]
        ? `${process.env[suffix.split("/")[0].toUpperCase().replace("-", "_")]}\\${suffix.split("/").slice(1).join("\\")}`
        : `${process.env.SYSTEMDRIVE ?? "C:"}\\${suffix.replace(/\//g, "\\")}`;
      steamPaths.push(expanded);
    }
    return steamPaths;
  }

  private async getSteamUserConfigPath(
    steamPaths: string[],
    steamUserId?: string
  ): Promise<string> {
    const candidates: { mtime: number; path: string }[] = [];

    for (const steamPath of steamPaths) {
      const userDataPath = `${steamPath}/userdata`;
      let entries: string[];
      try {
        entries = await fs.readdir(userDataPath);
      } catch {
        continue;
      }
      for (const userId of entries) {
        if (!/^\d+$/.test(userId)) continue;
        if (steamUserId !== undefined && userId !== steamUserId) continue;
        const configPath = `${userDataPath}/${userId}/config/localconfig.vdf`;
        try {
          const stat = await fs.stat(configPath);
          candidates.push({ mtime: stat.mtimeMs, path: configPath });
        } catch {
          // skip missing config
        }
      }
    }

    candidates.sort((a, b) => b.mtime - a.mtime);
    if (candidates.length === 0) {
      throw new Error("Could not find a Steam user localconfig.vdf file");
    }
    return candidates[0].path;
  }

  private isPanelControlManagedCommand(options: string): boolean {
    return options.startsWith("%command%") && options.includes("panel-control");
  }

  public isGameMonitoringEnabledFromOptions(options: string): boolean {
    return options.startsWith("%command%") && options.includes("panel-control");
  }

  private getVdfValue(contents: string, key: string): string | undefined {
    const regex = new RegExp(
      `"${key}"\\s+"((?:\\\\.|[^"])*)*"`,
      "g"
    );
    const match = regex.exec(contents);
    if (!match) return undefined;
    return vdfParser.decodeValue(match[1]);
  }

  private isSteamRuntime(name: string): boolean {
    return /^(steam linux runtime|proton(?:\s|$)|steamworks common redistributables)/i.test(name);
  }

  private async gameExecutableProcessName(
    installPath: string,
    executablePath: string,
    cmdLine: string
  ): Promise<string | undefined> {
    const executable = executablePath.replace(/ \(deleted\)$/, "");
    if (executable.startsWith(installPath)) {
      return executable.split("/").pop() ?? undefined;
    }

    const processNames: string[] = [];
    if (cmdLine) {
      for (const argument of cmdLine.split(" ")) {
        if (argument) processNames.push(argument);
      }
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