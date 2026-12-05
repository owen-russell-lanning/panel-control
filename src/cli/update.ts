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

export async function update(repo: string, verbose: boolean): Promise<void> {
  const log = (msg: string) => {
    if (verbose) {
      process.stderr.write(`[panelctl] ${msg}\n`);
    }
  };

  const apiUrl = `https://api.github.com/repos/${repo}/releases/latest`;
  log(`Fetching latest release from ${apiUrl}`);

  let release: GitHubRelease;
  try {
    release = await fetchJson<GitHubRelease>(apiUrl);
  } catch (err) {
    throw new Error(
      `Failed to fetch latest release from ${repo}: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const archAsset = release.assets.find(
    (a) => a.name.startsWith("panel-control-arch-") && a.name.endsWith(".tar.gz")
  );

  if (!archAsset) {
    throw new Error(
      `No Arch release asset (panel-control-arch-*.tar.gz) found in ${repo}/releases/latest`
    );
  }

  log(`Found asset: ${archAsset.name} (tag ${release.tag_name})`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "panelctl-update-"));
  const tarballPath = path.join(tmpDir, archAsset.name);
  const extractDir = path.join(tmpDir, "extracted");

  try {
    log(`Downloading ${archAsset.browser_download_url}`);
    await downloadFile(archAsset.browser_download_url, tarballPath, verbose);

    log("Extracting...");
    fs.mkdirSync(extractDir, { recursive: true });
    execSync(`tar xzf "${tarballPath}" -C "${extractDir}"`, { stdio: "inherit" });

    const installScript = path.join(extractDir, "install-arch.sh");
    if (!fs.existsSync(installScript)) {
      throw new Error("install-arch.sh not found in release bundle");
    }

    log("Running install-arch.sh (--skip-build)...");
    execSync(`bash "${installScript}" --skip-build`, { stdio: "inherit" });

    log("Update complete.");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
