import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { execSync } from "child_process";
import { downloadFile, fetchJson } from "./http";
import { APP_NAME } from "./types";

interface GitHubAsset {
  name: string;
  browser_download_url: string;
}

interface GitHubRelease {
  tag_name: string;
  assets: GitHubAsset[];
}

interface UpdateCheck {
  current: string;
  latest: string;
  updateAvailable: boolean;
  release: GitHubRelease | null;
}

export async function checkForUpdate(repo: string): Promise<UpdateCheck> {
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
  return {
    current,
    latest,
    updateAvailable: latest !== current,
    release,
  };
}

async function getInstalledVersion(): Promise<string> {
  try {
    const { getVersion } = await import("./output");
    return getVersion();
  } catch {
    return "unknown";
  }
}

export async function update(repo: string, verbose: boolean): Promise<void> {
  const log = (msg: string) => {
    process.stderr.write(`[panelctl] ${msg}\n`);
  };

  const { current, latest, updateAvailable, release } = await checkForUpdate(repo);

  if (!updateAvailable || !release) {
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

  const archAsset = release.assets.find(
    (a) => a.name.startsWith("panel-control-arch-") && a.name.endsWith(".tar.gz")
  );

  if (!archAsset) {
    throw new Error(
      `No Arch release asset (panel-control-arch-*.tar.gz) found in ${repo}/releases/latest`
    );
  }

  log(`Downloading ${archAsset.name}...`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "panelctl-update-"));
  const tarballPath = path.join(tmpDir, archAsset.name);
  const extractDir = path.join(tmpDir, "extracted");

  try {
    await downloadFile(archAsset.browser_download_url, tarballPath, verbose);

    log("Extracting...");
    fs.mkdirSync(extractDir, { recursive: true });
    execSync(`tar xzf "${tarballPath}" -C "${extractDir}"`, { stdio: "inherit" });

    const installScript = path.join(extractDir, "install-arch.sh");
    if (!fs.existsSync(installScript)) {
      throw new Error("install-arch.sh not found in release bundle");
    }

    log("Installing...");
    execSync(`bash "${installScript}" --skip-build`, { stdio: "inherit" });

    log("Restarting service...");
    try {
      execSync(`systemctl --user restart ${APP_NAME}.service`, {
        stdio: "inherit",
      });
    } catch {
      log("Service restart failed. You may need to start it manually.");
    }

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
