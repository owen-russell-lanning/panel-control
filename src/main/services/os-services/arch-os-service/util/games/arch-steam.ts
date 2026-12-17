import type { FullscreenApp } from "../../../../../../shared/types/fullscreen-app";
import type { SteamGame } from "../../../../../../shared/types/fullscreen-app";
import type { SteamGameInstall } from "../../../../../../shared/types/steam-game-install";
import * as fs from "node:fs/promises";
import { readText } from "../../../../../../shared/utils/fs.util";
import {
  extractAppIdFromFilename,
  parseInstallDirectoryFromPath,
  readSteamUserProfiles,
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
  ".local/share/Steam",
  ".steam/root",
  ".steam/steam",
  ".var/app/com.valvesoftware.Steam/.local/share/Steam",
];

const PANEL_CONTROL_OUTPUT_FOLDER =
  "output_folder=$HOME/.local/share/panel-control/mangohud";
const MANGO_HUD_CONFIG_REGEX = /^MANGOHUD_CONFIG=(\S+)\s+mangohud\s+%command%(?:\s+|$)/i;
const MANGOHUD_COMMAND =
  "MANGOHUD_CONFIG=alpha=0,background_alpha=0,read_cfg,autostart_log=1,log_interval=500,output_folder=$HOME/.local/share/panel-control/mangohud mangohud %command%";

const vdfParser = new VdfParser();

export class ArchSteam {
  public async getSteamGameInstalls(): Promise<SteamGameInstall[]> {
    const steamPaths = await this.getSteamPaths();
    const userIds = await this.getSteamUserIds(steamPaths);
    const userProfiles = await readSteamUserProfiles(steamPaths);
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
            const userProfile = userProfiles.get(userId);

            installs.push({
              path: resolvedPath,
              appId: appIdStr,
              name,
              steamUserId: userId,
              steamUserName: userProfile?.name,
              steamUserAvatar: userProfile?.avatar,
            });
          }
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

  public async getRunningGame(
    excludedGameIds: string[] = []
  ): Promise<FullscreenApp | null> {
    const excludedGames = new Set(excludedGameIds);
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
      if (excludedGames.has(`steam:${install.appId}`)) continue;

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

  public async setGameMonitoring(
    game: SteamGame,
    enabled: boolean
  ): Promise<string | undefined> {
    await this.ensureSteamIsNotRunning();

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
          updatedOptions = MANGOHUD_COMMAND;
        } else {
          updatedOptions = `${MANGOHUD_COMMAND} ${trailing}`;
        }
      }
    } else {
      updatedOptions = trailingOptions;
    }

    if (enabled) {
      const home = process.env.HOME ?? "/home";
      const logPath = `${home}/.local/share/panel-control/mangohud`;
      await fs.mkdir(logPath, { recursive: true });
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

  private async ensureSteamIsNotRunning(): Promise<void> {
    let entries: string[];
    try {
      entries = await fs.readdir("/proc");
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!/^\d+$/.test(entry)) continue;
      try {
        const comm = await readText(`/proc/${entry}/comm`);
        if (
          comm &&
          (comm.toLowerCase() === "steam" ||
            comm.toLowerCase() === "steamwebhelper")
        ) {
          throw new Error(
            "Fully quit Steam before changing per-game monitoring settings"
          );
        }
      } catch {
        // skip processes we can't read
      }
    }
  }

  private stripMangohudPrefix(options: string): string {
    return options
      .replace(
        /^(?:MANGOHUD_CONFIG=\S+\s+)?mangohud\s+%command%(?:\s+|$)/i,
        ""
      )
      .trimStart();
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

  public async getSteamPaths(): Promise<string[]> {
    const home = process.env.HOME ?? "/home";
    const steamPaths: string[] = [];
    if (process.env.STEAM_DIR) {
      steamPaths.push(process.env.STEAM_DIR);
    }
    for (const suffix of STEAM_PATH_SUFFIXES) {
      steamPaths.push(`${home}/${suffix}`);
    }
    return steamPaths;
  }

  public async getSteamUserConfigPath(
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
        if (userId !== "0" && /^\d+$/.test(userId)) {
          userIds.add(userId);
        }
      }
    }
    return Array.from(userIds);
  }

  private isPanelControlManagedCommand(options: string): boolean {
    const match = MANGO_HUD_CONFIG_REGEX.exec(options);
    if (!match) return false;
    const config = match[1];
    const parts = config.split(",");
    return (
      parts.includes("autostart_log=1") &&
      parts.includes(PANEL_CONTROL_OUTPUT_FOLDER)
    );
  }

  public async isGameMonitoringEnabled(game: SteamGame): Promise<boolean> {
    const options = await this.getGameLaunchOptions(game);
    return this.isGameMonitoringEnabledFromOptions(options);
  }

  public isGameMonitoringEnabledFromOptions(options: string): boolean {
    return (
      options.startsWith(MANGOHUD_COMMAND) ||
      this.isPanelControlManagedCommand(options)
    );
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
