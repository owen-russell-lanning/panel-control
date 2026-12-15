import { execFileSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as winston from "winston";
import { imageBufferToDataUrl } from "../../shared/utils";
import { getWallpaperEngineBackgroundPath } from "./os-services/windows-os-service/wallpaper-engine";

const COMMAND_TIMEOUT_MS = 5000;

export class DesktopBackgroundService {
  constructor(private readonly logger: winston.Logger) {}

  public getDataUrl(): string | null {
    const filePath = this.getBackgroundPath();
    if (!filePath) {
      return null;
    }
    try {
      return imageBufferToDataUrl(fs.readFileSync(filePath));
    } catch (error) {
      this.logger.warn(
        `Unable to read desktop background ${filePath}: ${error}`
      );
      return null;
    }
  }

  private getBackgroundPath(): string | null {
    if (process.platform === "win32") {
      return this.getWindowsBackgroundPath();
    }
    if (process.platform === "linux") {
      return this.getLinuxBackgroundPath();
    }
    return null;
  }

  private getLinuxBackgroundPath(): string | null {
    for (const schema of [
      "org.gnome.desktop.background",
      "org.cinnamon.desktop.background",
    ]) {
      const filePath = this.getGnomeBackgroundPath(schema);
      if (filePath) {
        return filePath;
      }
    }
    return (
      this.getMateBackgroundPath() ??
      this.getXfceBackgroundPath() ??
      this.getKdeBackgroundPath()
    );
  }

  private getGnomeBackgroundPath(schema: string): string | null {
    const colorScheme = this.runCommand("gsettings", [
      "get",
      "org.gnome.desktop.interface",
      "color-scheme",
    ]);
    const preferDark = unquote(colorScheme ?? "") === "prefer-dark";
    const keys = preferDark
      ? ["picture-uri-dark", "picture-uri"]
      : ["picture-uri", "picture-uri-dark"];
    for (const key of keys) {
      const output = this.runCommand("gsettings", ["get", schema, key]);
      if (output === null) {
        continue;
      }
      const uri = unquote(output);
      if (!uri) {
        continue;
      }
      const filePath = fileUriToPath(uri);
      if (isFile(filePath)) {
        return filePath;
      }
    }
    return null;
  }

  private getMateBackgroundPath(): string | null {
    const output = this.runCommand("gsettings", [
      "get",
      "org.mate.background",
      "picture-filename",
    ]);
    if (output === null) {
      return null;
    }
    const filePath = unquote(output);
    return isFile(filePath) ? filePath : null;
  }

  private getXfceBackgroundPath(): string | null {
    const properties = this.runCommand("xfconf-query", [
      "-c",
      "xfce4-desktop",
      "-l",
    ]);
    if (properties === null) {
      return null;
    }
    const imageProperties = properties
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => /\/(last-image|image-path)$/.test(line));
    for (const property of imageProperties) {
      const output = this.runCommand("xfconf-query", [
        "-c",
        "xfce4-desktop",
        "-p",
        property,
      ]);
      if (output === null) {
        continue;
      }
      const filePath = output.trim();
      if (isFile(filePath)) {
        return filePath;
      }
    }
    return null;
  }

  private getKdeBackgroundPath(): string | null {
    const configPath = path.join(
      os.homedir(),
      ".config/plasma-org.kde.shell-appletsrc"
    );
    let contents: string;
    try {
      contents = fs.readFileSync(configPath, "utf8");
    } catch {
      return null;
    }
    for (const match of contents.matchAll(/^\s*Image=(.+)$/gm)) {
      const filePath = fileUriToPath(match[1].trim());
      if (isFile(filePath)) {
        return filePath;
      }
    }
    return null;
  }

  private getWindowsBackgroundPath(): string | null {
    const wallpaperEngineBackground = getWallpaperEngineBackgroundPath(this.logger);
    if (wallpaperEngineBackground) {
      return wallpaperEngineBackground;
    }

    const script = [
      "$wallpaper = (Get-ItemProperty -Path 'HKCU:\\Control Panel\\Desktop' -Name WallPaper -ErrorAction SilentlyContinue).WallPaper",
      "if ($wallpaper -and (Test-Path -LiteralPath $wallpaper)) { (Resolve-Path -LiteralPath $wallpaper).Path }",
    ].join("; ");
    const output = this.runCommand("powershell.exe", [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      script,
    ]);
    const registryPath = output?.trim();
    if (registryPath && isFile(registryPath)) {
      return registryPath;
    }
    if (!process.env.APPDATA) {
      return null;
    }
    const fallbackPath = path.join(
      process.env.APPDATA,
      "Microsoft",
      "Windows",
      "Themes",
      "TranscodedWallpaper"
    );
    return isFile(fallbackPath) ? fallbackPath : null;
  }

  private runCommand(program: string, args: string[]): string | null {
    try {
      return execFileSync(program, args, {
        encoding: "utf8",
        timeout: COMMAND_TIMEOUT_MS,
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch {
      return null;
    }
  }
}

function unquote(value: string): string {
  return value.trim().replace(/^'+|'+$/g, "");
}

function fileUriToPath(uri: string): string {
  const prefix = "file://";
  if (!uri.startsWith(prefix)) {
    return uri;
  }
  const encoded = uri.slice(prefix.length);
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
}

function isFile(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}
