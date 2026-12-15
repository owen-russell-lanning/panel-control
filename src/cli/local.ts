import { execSync, spawn } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { PanelBackend, StatusResult, SERVICE_NAME, APP_NAME } from "./types";

function runSystemd(args: string[]): string {
  return execSync(`systemctl --user ${args.join(" ")}`, {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  }).trim();
}

function runSystemdIgnoreFail(args: string[]): string {
  try {
    return runSystemd(args);
  } catch {
    return "";
  }
}

export class LocalSystemdBackend implements PanelBackend {
  constructor(private readonly verbose: boolean) {}

  log(msg: string): void {
    if (this.verbose) {
      process.stderr.write(`[panelctl] ${msg}\n`);
    }
  }

  async start(): Promise<void> {
    this.log("Starting local service...");
    execSync(`systemctl --user start ${SERVICE_NAME}`, { stdio: "inherit" });
  }

  async stop(): Promise<void> {
    this.log("Stopping local service...");
    execSync(`systemctl --user stop ${SERVICE_NAME}`, { stdio: "inherit" });
  }

  async restart(): Promise<void> {
    this.log("Restarting local service...");
    execSync(`systemctl --user restart ${SERVICE_NAME}`, { stdio: "inherit" });
  }

  async status(): Promise<StatusResult> {
    const active = runSystemdIgnoreFail(["is-active", SERVICE_NAME]) || "inactive";
    const enabled = runSystemdIgnoreFail(["is-enabled", SERVICE_NAME]) || "disabled";
    return {
      app: APP_NAME,
      installed: active ? "yes" : "no",
      active,
      enabled,
    };
  }

  async enable(): Promise<void> {
    execSync(`systemctl --user enable ${SERVICE_NAME}`, { stdio: "inherit" });
  }

  async disable(): Promise<void> {
    execSync(`systemctl --user disable ${SERVICE_NAME}`, { stdio: "inherit" });
  }

  async logs(): Promise<never> {
    const { spawn } = await import("child_process");
    const child = spawn("journalctl", [
      "--user",
      `-u${SERVICE_NAME}`,
      "-f",
    ], { stdio: "inherit" });
    return new Promise(() => {
      child.on("exit", () => process.exit(0));
    });
  }

  private findScript(name: string): string {
    const candidates = [
      // Next to the compiled CLI (release bundle / dev run)
      path.join(path.dirname(process.argv[1]), name),
      // Installed location (~/.local/bin/)
      path.join(process.env.HOME ?? "", ".local/bin", name),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    throw new Error(`${name} not found`);
  }

  async install(): Promise<void> {
    const installScript = this.findScript("install-arch.sh");
    execSync(`bash ${installScript}`, { stdio: "inherit" });
  }

  async uninstall(): Promise<void> {
    const uninstallScript = this.findScript("uninstall-arch.sh");
    execSync(`bash ${uninstallScript}`, { stdio: "inherit" });
  }
}

export async function startWindowsApp(verbose: boolean): Promise<void> {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) {
    throw new Error("LOCALAPPDATA is not set; cannot locate the Panel Control installation.");
  }

  const installDir = path.join(localAppData, APP_NAME);
  const electronPath = path.join(
    installDir,
    "node_modules",
    "electron",
    "dist",
    "electron.exe"
  );
  if (!fs.existsSync(electronPath)) {
    throw new Error(`Panel Control's Electron executable was not found at ${electronPath}`);
  }

  if (verbose) {
    process.stderr.write(`[panelctl] Launching Panel Control from ${installDir}\n`);
  }

  await new Promise<void>((resolve, reject) => {
    const child = spawn(electronPath, [installDir], {
      cwd: installDir,
      detached: true,
      stdio: "ignore",
    });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}
