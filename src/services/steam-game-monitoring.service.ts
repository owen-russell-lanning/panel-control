import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as winston from "winston";
import { SteamGame } from "../types";

interface VdfToken {
  value: string;
  start: number;
  end: number;
  kind: "value" | "open" | "close";
}

interface VdfNode {
  key: VdfToken;
  value?: VdfToken;
  close?: VdfToken;
  children?: VdfNode[];
}

const MANGOHUD_COMMAND =
  "MANGOHUD_CONFIG=alpha=0,background_alpha=0,read_cfg,autostart_log=1,log_interval=500,output_folder=$HOME/.local/share/panel-control/mangohud mangohud %command%";
const MANGOHUD_COMMAND_PREFIX =
  /^(?:MANGOHUD_CONFIG=\S+\s+)?mangohud\s+%command%(?:\s+|$)/i;
const PANEL_CONTROL_OUTPUT_FOLDER =
  "output_folder=$HOME/.local/share/panel-control/mangohud";

function isPanelControlManagedCommand(options: string): boolean {
  const config = /^MANGOHUD_CONFIG=(\S+)\s+mangohud\s+%command%(?:\s+|$)/i
    .exec(options)?.[1]
    ?.split(",");
  if (!config) {
    return false;
  }
  return (
    config.includes("autostart_log=1") &&
    config.includes(PANEL_CONTROL_OUTPUT_FOLDER)
  );
}

export class SteamGameMonitoringService {
  constructor(private readonly logger: winston.Logger) {}

  public getGamesWithMonitoringInstalled(games: SteamGame[]): SteamGame[] {
    try {
      const contents = fs.readFileSync(this.getSteamUserConfigPath(), "utf-8");
      const root = this.parseVdf(contents);
      return games.filter((game) => {
        const options = this.getLaunchOptions(root, game.appId);
        return options ? isPanelControlManagedCommand(options) : false;
      });
    } catch (error) {
      this.logger.warn(`Unable to read MangoHud game configuration: ${error}`);
      return [];
    }
  }

  public setGameMonitoring(
    game: SteamGame,
    enabled: boolean,
    restoreOptions?: string
  ): string {
    this.ensureSteamIsNotRunning();
    const configPath = this.getSteamUserConfigPath();
    const contents = fs.readFileSync(configPath, "utf-8");
    const root = this.parseVdf(contents);
    const appNode = this.findVdfNode(root, [
      "UserLocalConfigStore",
      "Software",
      "Valve",
      "Steam",
      "apps",
      game.appId,
    ]);
    const launchOptions = appNode?.children?.find(
      (child) => child.key.value === "LaunchOptions"
    );
    const currentOptions = launchOptions?.value?.value ?? "";
    const isManagedOption =
      currentOptions.startsWith(MANGOHUD_COMMAND) ||
      isPanelControlManagedCommand(currentOptions);
    const trailingOptions = MANGOHUD_COMMAND_PREFIX.test(currentOptions)
      ? currentOptions.replace(MANGOHUD_COMMAND_PREFIX, "").trimStart()
      : currentOptions;
    const originalOptions = isManagedOption
      ? restoreOptions ?? trailingOptions
      : currentOptions;
    const updatedOptions = enabled
      ? currentOptions.startsWith(MANGOHUD_COMMAND)
        ? currentOptions
        : `${MANGOHUD_COMMAND}${trailingOptions ? ` ${trailingOptions}` : ""}`
      : restoreOptions !== undefined &&
          isManagedOption &&
          trailingOptions ===
            restoreOptions.replace(MANGOHUD_COMMAND_PREFIX, "").trimStart()
        ? restoreOptions
        : currentOptions.replace(MANGOHUD_COMMAND_PREFIX, "");
    if (enabled) {
      fs.mkdirSync(
        path.join(os.homedir(), ".local", "share", "panel-control", "mangohud"),
        { recursive: true }
      );
    }

    const updatedContents = this.updateLaunchOptions(
      contents,
      root,
      appNode,
      launchOptions?.value,
      game.appId,
      updatedOptions,
      configPath
    );
    const temporaryPath = `${configPath}.${process.pid}.tmp`;
    fs.writeFileSync(temporaryPath, updatedContents, "utf-8");
    fs.renameSync(temporaryPath, configPath);
    return originalOptions;
  }

  private ensureSteamIsNotRunning(): void {
    let processIds: string[];
    try {
      processIds = fs.readdirSync("/proc");
    } catch (error) {
      throw new Error(`Unable to verify whether Steam is running: ${error}`);
    }

    for (const processId of processIds) {
      if (!/^\d+$/.test(processId)) {
        continue;
      }
      let processName: string;
      try {
        processName = fs
          .readFileSync(`/proc/${processId}/comm`, "utf-8")
          .trim()
          .toLowerCase();
      } catch {
        continue;
      }
      if (processName === "steam" || processName === "steamwebhelper") {
        throw new Error(
          "Fully quit Steam before changing per-game monitoring settings"
        );
      }
    }
  }

  private updateLaunchOptions(
    contents: string,
    root: VdfNode[],
    appNode: VdfNode | undefined,
    launchOptionValue: VdfToken | undefined,
    appId: string,
    options: string,
    configPath: string
  ): string {
    const escapedOptions = `"${options
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')}"`;
    if (launchOptionValue) {
      return (
        contents.slice(0, launchOptionValue.start) +
        escapedOptions +
        contents.slice(launchOptionValue.end)
      );
    }

    const appsNode = this.findVdfNode(root, [
      "UserLocalConfigStore",
      "Software",
      "Valve",
      "Steam",
      "apps",
    ]);
    const parentNode =
      appNode?.close
        ? appNode
        : appsNode ??
          this.findVdfNode(root, [
            "UserLocalConfigStore",
            "Software",
            "Valve",
            "Steam",
          ]);
    if (!parentNode?.close) {
      throw new Error(`Could not locate Steam app settings in ${configPath}`);
    }
    const indentation =
      /^\s*/.exec(
        contents.slice(
          contents.lastIndexOf("\n", parentNode.close.start - 1) + 1,
          parentNode.close.start
        )
      )?.[0] ?? "";
    let insertion: string;
    if (appNode?.close) {
      insertion = `\n${indentation}\t"LaunchOptions"\t\t${escapedOptions}`;
    } else if (appsNode) {
      insertion = `\n${indentation}\t"${appId}"\t\t{\n${indentation}\t\t\t"LaunchOptions"\t\t${escapedOptions}\n${indentation}\t\t}`;
    } else {
      insertion = `\n${indentation}\t"apps"\t\t{\n${indentation}\t\t\t"${appId}"\t\t{\n${indentation}\t\t\t\t"LaunchOptions"\t\t${escapedOptions}\n${indentation}\t\t\t}\n${indentation}\t\t}`;
    }
    return (
      contents.slice(0, parentNode.close.start) +
      insertion +
      contents.slice(parentNode.close.start)
    );
  }

  private getLaunchOptions(
    root: VdfNode[],
    appId: string
  ): string | undefined {
    const appNode = this.findVdfNode(root, [
      "UserLocalConfigStore",
      "Software",
      "Valve",
      "Steam",
      "apps",
      appId,
    ]);
    return appNode?.children?.find(
      (child) => child.key.value === "LaunchOptions"
    )?.value?.value;
  }

  private getSteamUserConfigPath(): string {
    const home = os.homedir();
    const steamPaths = [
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
    ].filter((steamPath): steamPath is string => Boolean(steamPath));
    const candidates = steamPaths.flatMap((steamPath) => {
      const userDataPath = path.join(steamPath, "userdata");
      try {
        return fs
          .readdirSync(userDataPath, { withFileTypes: true })
          .filter((entry) => entry.isDirectory() && /^\d+$/.test(entry.name))
          .map((entry) =>
            path.join(userDataPath, entry.name, "config", "localconfig.vdf")
          )
          .filter((filePath) => fs.existsSync(filePath));
      } catch {
        return [];
      }
    });
    const activeConfig = candidates
      .map((filePath) => ({
        filePath,
        modifiedAt: fs.statSync(filePath).mtimeMs,
      }))
      .sort((left, right) => right.modifiedAt - left.modifiedAt)[0]?.filePath;
    if (!activeConfig) {
      throw new Error("Could not find a Steam user localconfig.vdf file");
    }
    return activeConfig;
  }

  private parseVdf(contents: string): VdfNode[] {
    const tokens = this.tokenizeVdf(contents);
    let index = 0;
    const parseObject = (): VdfNode[] => {
      const nodes: VdfNode[] = [];
      while (index < tokens.length && tokens[index].kind !== "close") {
        const key = tokens[index++];
        const next = tokens[index++];
        if (!key || !next || key.kind !== "value") {
          throw new Error("Invalid Steam VDF structure");
        }
        if (next.kind === "open") {
          const children = parseObject();
          const close = tokens[index++];
          if (!close || close.kind !== "close") {
            throw new Error("Unclosed Steam VDF object");
          }
          nodes.push({ key, close, children });
        } else if (next.kind === "value") {
          nodes.push({ key, value: next });
        } else {
          throw new Error("Invalid Steam VDF value");
        }
      }
      return nodes;
    };
    return parseObject();
  }

  private findVdfNode(
    nodes: VdfNode[],
    keys: string[]
  ): VdfNode | undefined {
    let currentNodes = nodes;
    let current: VdfNode | undefined;
    for (const key of keys) {
      current = currentNodes.find((node) => node.key.value === key);
      if (!current) {
        return undefined;
      }
      currentNodes = current.children ?? [];
    }
    return current;
  }

  private tokenizeVdf(contents: string): VdfToken[] {
    const tokens: VdfToken[] = [];
    let index = 0;
    while (index < contents.length) {
      if (/\s/.test(contents[index])) {
        index += 1;
        continue;
      }
      if (contents.startsWith("//", index)) {
        const lineEnd = contents.indexOf("\n", index);
        index = lineEnd < 0 ? contents.length : lineEnd + 1;
        continue;
      }
      const start = index;
      if (contents[index] === "{" || contents[index] === "}") {
        const kind = contents[index] === "{" ? "open" : "close";
        tokens.push({ value: contents[index], start, end: ++index, kind });
        continue;
      }
      if (contents[index] === '"') {
        index += 1;
        let value = "";
        while (index < contents.length && contents[index] !== '"') {
          if (contents[index] === "\\" && index + 1 < contents.length) {
            index += 1;
          }
          value += contents[index++];
        }
        if (contents[index] !== '"') {
          throw new Error("Unterminated Steam VDF string");
        }
        index += 1;
        tokens.push({ value, start, end: index, kind: "value" });
        continue;
      }
      while (
        index < contents.length &&
        !/\s/.test(contents[index]) &&
        contents[index] !== "{" &&
        contents[index] !== "}"
      ) {
        index += 1;
      }
      tokens.push({
        value: contents.slice(start, index),
        start,
        end: index,
        kind: "value",
      });
    }
    return tokens;
  }
}
