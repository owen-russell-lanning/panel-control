import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import * as winston from "winston";

const COMMAND_TIMEOUT_MS = 5000;

export function getWallpaperEngineBackgroundPath(
  logger: winston.Logger
): string | null {
  const script = [
    "$ProgressPreference = 'SilentlyContinue'",
    "$installPath = (Get-ItemProperty -Path 'HKCU:\\Software\\WallpaperEngine' -Name installPath -ErrorAction SilentlyContinue).installPath",
    "if ($installPath -and (Test-Path -LiteralPath $installPath)) { $installPath }",
  ].join("; ");
  const executablePath = runPowerShell(script)?.trim();
  if (!executablePath) {
    return null;
  }

  const configPath = path.join(path.dirname(executablePath), "config.json");
  if (!isFile(configPath)) {
    return null;
  }

  let root: unknown;
  try {
    root = JSON.parse(fs.readFileSync(configPath, "utf8"));
  } catch (error) {
    logger.warn(`Unable to read Wallpaper Engine config ${configPath}: ${error}`);
    return null;
  }

  const rootObject = asRecord(root);
  if (!rootObject) {
    return null;
  }
  const currentUser = process.env.USERNAME
    ? asRecord(rootObject[process.env.USERNAME])
    : undefined;
  const user =
    currentUser && asRecord(currentUser.general)
      ? currentUser
      : Object.values(rootObject).find(
          (value): value is Record<string, unknown> =>
            !!asRecord(value) && !!asRecord(asRecord(value)?.general)
        );
  const general = user ? asRecord(user.general) : undefined;
  if (!general) {
    return null;
  }

  const wallpaperConfig = asRecord(general.wallpaperconfig);
  const selectedWallpapers = wallpaperConfig?.selectedwallpapers;
  const browser = asRecord(general.browser);
  const selectedFile =
    getSelectedWallpaperFile(
      selectedWallpapers,
      typeof browser?.lastselectedmonitor === "string"
        ? browser.lastselectedmonitor
        : undefined
    ) ?? getRecentWallpaperFile(general.wallpaperconfigrecent);
  if (!selectedFile) {
    return null;
  }

  return getWallpaperEngineImagePath(selectedFile, configPath);
}

function runPowerShell(script: string): string | null {
  try {
    return execFileSync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      {
        encoding: "utf8",
        timeout: COMMAND_TIMEOUT_MS,
        stdio: ["ignore", "pipe", "ignore"],
      }
    );
  } catch {
    return null;
  }
}

function isFile(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function getSelectedWallpaperFile(
  selectedWallpapers: unknown,
  preferredMonitor?: string
): string | null {
  const selected = asRecord(selectedWallpapers);
  if (!selected) {
    return null;
  }

  const monitorKeys = Object.keys(selected)
    .filter((key) => /^Monitor\d+$/i.test(key))
    .sort((left, right) => {
      const leftNumber = Number(left.replace(/\D/g, ""));
      const rightNumber = Number(right.replace(/\D/g, ""));
      return leftNumber - rightNumber;
    });
  const candidates = [
    preferredMonitor,
    "Monitor0",
    ...monitorKeys,
  ].filter((key, index, keys): key is string => !!key && keys.indexOf(key) === index);

  for (const monitor of candidates) {
    const file = asRecord(selected[monitor])?.file;
    if (typeof file === "string" && file.trim()) {
      return file.trim();
    }
  }
  return null;
}

function getRecentWallpaperFile(recent: unknown): string | null {
  if (!Array.isArray(recent)) {
    return null;
  }

  for (const entry of recent) {
    const config = asRecord(asRecord(entry)?.config);
    const file = getSelectedWallpaperFile(config?.selectedwallpapers, "Monitor0");
    if (file) {
      return file;
    }
  }
  return null;
}

function resolveWallpaperPath(filePath: string, basePath: string): string {
  const normalizedPath = filePath.replace(/[\\/]/g, path.sep);
  return path.isAbsolute(normalizedPath)
    ? path.normalize(normalizedPath)
    : path.resolve(basePath, normalizedPath);
}

function isStaticImagePath(filePath: string): boolean {
  return [".bmp", ".jpeg", ".jpg", ".png", ".tif", ".tiff", ".webp"].includes(
    path.extname(filePath).toLowerCase()
  );
}

function getWallpaperEngineImagePath(
  selectedFile: string,
  configPath: string
): string | null {
  const installDir = path.dirname(configPath);
  const selectedPath = resolveWallpaperPath(selectedFile, installDir);
  if (isStaticImagePath(selectedPath) && isFile(selectedPath)) {
    return selectedPath;
  }

  const projectPath =
    path.basename(selectedPath).toLowerCase() === "project.json"
      ? selectedPath
      : path.join(path.dirname(selectedPath), "project.json");
  if (!isFile(projectPath)) {
    return null;
  }

  let project: Record<string, unknown> | undefined;
  try {
    project = asRecord(JSON.parse(fs.readFileSync(projectPath, "utf8")));
  } catch {
    return null;
  }
  if (!project) {
    return null;
  }

  const projectDir = path.dirname(projectPath);
  const declaredFile =
    typeof project.file === "string"
      ? resolveWallpaperPath(project.file, projectDir)
      : undefined;
  if (declaredFile && isStaticImagePath(declaredFile) && isFile(declaredFile)) {
    return declaredFile;
  }

  const previewFiles = [
    typeof project.preview === "string"
      ? resolveWallpaperPath(project.preview, projectDir)
      : undefined,
    ...["preview.jpg", "preview.png", "preview.jpeg", "preview.webp"].map(
      (fileName) => path.join(projectDir, fileName)
    ),
  ];
  return (
    previewFiles.find(
      (filePath): filePath is string =>
        !!filePath && isStaticImagePath(filePath) && isFile(filePath)
    ) ?? null
  );
}
