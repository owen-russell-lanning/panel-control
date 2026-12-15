import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { execFileSync, execSync } from "child_process";
import { downloadFile, fetchJson } from "./http";
import { WindowsLocalBackend } from "./local";
import { APP_NAME } from "./types";

// Determine the current operating system platform.
const PLATFORM = process.platform; // "win32", "linux", "darwin"

/**
 * Checks whether the current platform is Windows.
 */
function isWindows(): boolean {
  return PLATFORM === "win32";
}

/**
 * Checks whether the current platform is Linux or macOS (Unix).
 */
function isUnix(): boolean {
  return PLATFORM !== "win32";
}

/**
 * Finds an asset for the current platform from a GitHub release.
 */
function findAssetForPlatform(
  release: GitHubRelease
): GitHubAsset | undefined {
  if (isWindows()) {
    return release.assets.find(
      (a) => a.name.startsWith("panel-control-windows-") && a.name.endsWith(".zip")
    );
  }
  // Linux/macOS: find the arch asset (original behavior)
  return release.assets.find(
    (a) => a.name.startsWith("panel-control-arch-") && a.name.endsWith(".tar.gz")
  );
}

export interface GitHubAsset {
  name: string;
  browser_download_url: string;
}

export interface GitHubRelease {
  tag_name: string;
  assets: GitHubAsset[];
}

export interface UpdateCheck {
  current: string;
  latest: string;
  updateAvailable: boolean;
  release: GitHubRelease | null;
}

/**
 * Gets the currently installed version of Panel Control.
 */
async function getInstalledVersion(): Promise<string> {
  try {
    const { getVersion } = await import("./output");
    return getVersion();
  } catch {
    return "unknown";
  }
}

/**
 * Extracts a platform release archive to the target directory.
 */
function extractReleaseArchive(archivePath: string, extractDir: string): void {
  if (isWindows()) {
    const quote = (value: string) => `'${value.replace(/'/g, "''")}'`;
    const script = `$ProgressPreference = 'SilentlyContinue'\nExpand-Archive -LiteralPath ${quote(archivePath)} -DestinationPath ${quote(extractDir)} -Force`;
    const encodedScript = Buffer.from(script, "utf16le").toString("base64");
    execFileSync(
      "powershell.exe",
      ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encodedScript],
      { stdio: "inherit" }
    );
    return;
  }
  execSync(`tar xzf "${archivePath}" -C "${extractDir}"`, {
    stdio: "inherit",
  });
}

/**
 * Runs the platform-specific install command with --skip-build.
 */
async function runPlatformInstall(
  extractDir: string
): Promise<void> {
  if (isWindows()) {
    // On Windows, run the PowerShell install script with --skip-build
    const installScript = path.join(extractDir, "install-windows.ps1");
    if (!fs.existsSync(installScript)) {
      throw new Error(
        "install-windows.ps1 not found in release bundle"
      );
    }
    const cmd = `powershell -NoProfile -ExecutionPolicy Bypass -File "${installScript}" --skip-build`;
    execSync(cmd, { stdio: "inherit" });
  } else {
    // Original Linux/macOS behavior
    const installScript = path.join(extractDir, "install-arch.sh");
    if (!fs.existsSync(installScript)) {
      throw new Error("install-arch.sh not found in release bundle");
    }
    execSync(`bash "${installScript}" --skip-build`, { stdio: "inherit" });
  }
}

/**
 * Restarts Panel Control after an update.
 */
async function restartService(): Promise<void> {
  if (isWindows()) {
    await new WindowsLocalBackend(false).start();
    return;
  }

  try {
    execSync(`systemctl --user restart ${APP_NAME}.service`, {
      stdio: "inherit",
    });
  } catch {
    // Log but don't fail the update
  }
}

/**
 * Determines the install directory based on platform.
 * On Windows, it's %LOCALAPPDATA%\panel-control
 * On Linux/macOS, it's ~/.local/share/panel-control
 */
function getInstallDir(): string {
  if (isWindows()) {
    return process.env.LOCALAPPDATA
      ? `${process.env.LOCALAPPDATA}\\panel-control`
      : "";
  }
  const home = process.env.HOME || "";
  return `${home}/.local/share/panel-control`;
}

/**
 * Main update function: checks for latest release and installs it.
 */
export async function update(repo: string, verbose: boolean): Promise<void> {
  const log = (msg: string) => {
    process.stderr.write(`[panelctl] ${msg}\n`);
  };

  const current = await getInstalledVersion();

  let release: GitHubRelease;
  try {
    release = await fetchJson<GitHubRelease>(
      `https://api.github.com/repos/${repo}/releases/latest`
    );
  } catch (err) {
    throw new Error(
      `Failed to fetch latest release from ${repo}: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const latest = release.tag_name.replace(/^release\//, "");

  // Check if an update is available
  if (latest === current) {
    log(`${APP_NAME} is already on the latest version (${current}). Nothing to update.`);
    return;
  }

  log(`Current version: ${current}`);
  log(`Latest version:  ${latest}`);

  let proceed = false;
  if (process.stdin.isTTY) {
    process.stderr.write(`Update ${APP_NAME} from ${current} to ${latest}? [y/N] `);
    const answer = await readStdin();
    proceed = answer.trim().toLowerCase() === "y" || answer.trim().toLowerCase() === "yes";
  } else {
    proceed = true;
    log("Non-interactive mode, proceeding with update.");
  }

  if (!proceed) {
    log("Update cancelled.");
    return;
  }

  const asset = findAssetForPlatform(release);

  if (!asset) {
    if (isWindows()) {
      throw new Error(
        `No Windows release asset (panel-control-windows-*.zip) found in ${repo}/releases/latest. ` +
        `Available assets: ${release.assets.map(a => a.name).join(", ")}`
      );
    }
    throw new Error(
      `No Arch release asset (panel-control-arch-*.tar.gz) found in ${repo}/releases/latest`
    );
  }

  log(`Downloading ${asset.name}...`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "panelctl-update-"));
  const tarballPath = path.join(tmpDir, asset.name);
  const extractDir = path.join(tmpDir, "extracted");

  try {
    await downloadFile(asset.browser_download_url, tarballPath, verbose);

    log("Extracting...");
    fs.mkdirSync(extractDir, { recursive: true });
    extractReleaseArchive(tarballPath, extractDir);

    log("Installing...");
    if (isWindows()) {
      await new WindowsLocalBackend(verbose).stop();
    }
    await runPlatformInstall(extractDir);

    log("Restarting Panel Control...");
    await restartService();

    log(`Update complete. ${APP_NAME} is now at ${latest}.`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function readStdin(): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    process.stdin.on("data", (chunk) => {
      chunks.push(chunk);
      if (chunk.includes(Buffer.from("\n"))) {
        process.stdin.pause();
        resolve(Buffer.concat(chunks).toString());
      }
    });
    process.stdin.on("end", () => {
      process.stdin.pause();
      resolve(Buffer.concat(chunks).toString());
    });
    process.stdin.resume();
  });
}