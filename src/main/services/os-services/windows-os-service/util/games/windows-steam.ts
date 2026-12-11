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
import path from "node:path";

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
    const steamPaths: string[] = [];

    if (process.env.STEAM_DIR) {
      steamPaths.push(process.env.STEAM_DIR);
    }

    if (process.env["ProgramFiles(x86)"]) {
      steamPaths.push(
        path.join(process.env["ProgramFiles(x86)"]!, "Steam")
      );
    }

    if (process.env.ProgramFiles) {
      steamPaths.push(
        path.join(process.env.ProgramFiles, "Steam")
      );
    }

    // Discover additional Steam installations from the Windows registry.
    try {
      const script = `
      $paths = @()

      $keys = @(
        "HKCU:\\Software\\Valve\\Steam",
        "HKLM:\\SOFTWARE\\WOW6432Node\\Valve\\Steam",
        "HKLM:\\SOFTWARE\\Valve\\Steam"
      )

      foreach ($key in $keys) {
        $item = Get-ItemProperty -Path $key -ErrorAction SilentlyContinue

        if ($item.SteamPath) {
          $paths += $item.SteamPath
        }

        if ($item.InstallPath) {
          $paths += $item.InstallPath
        }
      }

      $paths | ConvertTo-Json -Compress
    `;

      const { stdout } = await promisifyExecFile("powershell.exe", [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        script,
      ]);

      if (stdout.trim()) {
        const result = JSON.parse(stdout);
        const registryPaths = Array.isArray(result) ? result : [result];

        steamPaths.push(...registryPaths.filter(
          (value): value is string => typeof value === "string"
        ));
      }
    } catch {
      // Registry lookup failed; continue with discovered paths.
    }

    // Normalize and remove duplicate Steam paths.
    const uniqueSteamPaths = [
      ...new Map(
        steamPaths.map((steamPath) => [
          path.resolve(steamPath).toLowerCase(),
          path.resolve(steamPath),
        ])
      ).values(),
    ];

    const installs: SteamGameInstall[] = [];
    const seen = new Set<string>();

    for (const steamPath of uniqueSteamPaths) {
      const steamApps = path.join(steamPath, "steamapps");
      const userdataPath = path.join(steamPath, "userdata");

      // Get Steam user IDs from this installation.
      let userIds: string[];

      try {
        userIds = (await fs.readdir(userdataPath, {
          withFileTypes: true,
        }))
          .filter((entry) =>
            entry.isDirectory() && /^\d+$/.test(entry.name)
          )
          .map((entry) => entry.name);
      } catch {
        continue;
      }

      if (userIds.length === 0) continue;

      // Discover Steam library folders.
      const libraryFolders: string[] = [];

      const libraryFoldersText = await readText(
        path.join(steamApps, "libraryfolders.vdf")
      );

      if (libraryFoldersText) {
        for (const match of libraryFoldersText.matchAll(
          LIBRARY_PATH_REGEX
        )) {
          libraryFolders.push(vdfParser.decodeValue(match[1]));
        }
      }

      libraryFolders.push(steamApps);

      for (const userId of userIds) {
        for (const library of libraryFolders) {
          let entries: string[];

          try {
            entries = await fs.readdir(library);
          } catch {
            continue;
          }

          for (const filename of entries) {
            if (!MANIFEST_FILENAME_REGEX.test(filename)) continue;

            const contents = await readText(
              path.join(library, filename)
            );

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

            const installPath = path.join(
              library,
              "common",
              installDirName
            );

            let isDirectory = false;

            try {
              isDirectory = (await fs.stat(installPath)).isDirectory();
            } catch {
              continue;
            }

            if (!isDirectory) continue;

            let resolvedPath = installPath;

            try {
              resolvedPath = await fs.realpath(installPath);
            } catch {
              // Fall back to the install path as-is.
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
  const installs = await this.getSteamGameInstalls();

  if (installs.length === 0) return null;

  const installsById = new Map(
    installs.map((install) => [install.appId, install])
  );
  const excludedGames = new Set(excludedGameIds);
  const installsByProcessName = new Map<string, SteamGameInstall | null>();
  for (const install of installs) {
    const processNames = [
      path.basename(install.path),
      install.name,
    ].map((name) => this.normalizeProcessName(name));
    for (const processName of processNames) {
      if (!processName) continue;
      const existing = installsByProcessName.get(processName);
      if (existing && existing.appId !== install.appId) {
        installsByProcessName.set(processName, null);
      } else if (!installsByProcessName.has(processName)) {
        installsByProcessName.set(processName, install);
      }
    }
  }
  const gameProcessNames = [...installsByProcessName.keys()]
    .map((name) => `'${`${name}.exe`.replace(/'/g, "''")}'`)
    .join(", ");

  try {
    const script = `
      $gameProcessNames = @(${gameProcessNames})
      $windowedProcessIds = @{}
      Get-Process -ErrorAction SilentlyContinue |
        Where-Object { $_.MainWindowHandle -ne 0 } |
        ForEach-Object { $windowedProcessIds[[string]$_.Id] = $true }

      Get-CimInstance Win32_Process |
        Where-Object { $_.ExecutablePath -or ($gameProcessNames -contains $_.Name) } |
        ForEach-Object {
          [PSCustomObject]@{
            ProcessId = $_.ProcessId
            Name = $_.Name
            ExecutablePath = $_.ExecutablePath
            CommandLine = $_.CommandLine
            HasMainWindow = $windowedProcessIds.ContainsKey([string]$_.ProcessId)
          }
        } |
        ConvertTo-Json -Compress
    `;

    const { stdout } = await promisifyExecFile("powershell.exe", [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      script,
    ]);

    if (!stdout.trim()) return null;

    const result = JSON.parse(stdout);
    const processes = Array.isArray(result) ? result : [result];
    const runningGames: {
      game: FullscreenApp;
      hasMainWindow: boolean;
    }[] = [];

    for (const process of processes) {
      const pid = Number(process.ProcessId);
      if (!Number.isFinite(pid) || pid <= 0) continue;

      const executablePath =
        typeof process.ExecutablePath === "string"
          ? process.ExecutablePath
          : "";
      const processNameFromProcess =
        typeof process.Name === "string" ? path.basename(process.Name) : "";
      const executablePathNormalized = executablePath
        ? path.normalize(executablePath)
        : "";

      const pathMatch = executablePathNormalized
        ? installs.find((install) => {
            const installPath = path.normalize(install.path);

            return executablePathNormalized.toLowerCase().startsWith(
              installPath.toLowerCase() + path.sep
            );
          })
        : undefined;

      const commandLine = process.CommandLine ?? "";

      const appIdMatch = commandLine.match(
        /(?:^|\s)-?steamappid(?:=|\s+)(\d+)/i
      );

      let steamAppId: string | undefined = appIdMatch?.[1];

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

      const processNameKey = this.normalizeProcessName(processNameFromProcess);
      const install =
        pathMatch ??
        installsById.get(steamAppId ?? "") ??
        (processNameKey
          ? installsByProcessName.get(processNameKey)
          : undefined);

      if (!install) continue;
      if (steamAppId && install.appId !== steamAppId) continue;
      if (excludedGames.has(`steam:${install.appId}`)) continue;

      const processName = path.basename(
        executablePath || processNameFromProcess
      )
        .replace(/\.exe$/i, "");

      if (!processName) continue;

      runningGames.push({
        game: {
          processId: pid,
          processName,
          executablePath: executablePathNormalized || install.path,
          windowTitle: "",
          steamAppId: install.appId,
        },
        hasMainWindow: process.HasMainWindow === true,
      });
    }

    return (
      runningGames.find((candidate) => candidate.hasMainWindow)?.game ??
      runningGames[0]?.game ??
      null
    );
  } catch {
    return null;
  }
}

  private normalizeProcessName(name: string): string {
    return path
      .basename(name)
      .replace(/\.exe$/i, "")
      .trim()
      .toLowerCase();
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