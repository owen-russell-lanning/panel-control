import { execFileSync, execSync, spawn } from "child_process";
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

function powershellQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function runPowerShell(script: string): string {
  const scriptWithQuietProgress = `$ProgressPreference = 'SilentlyContinue'\n${script}`;
  const encodedScript = Buffer.from(scriptWithQuietProgress, "utf16le").toString("base64");
  return execFileSync(
    "powershell.exe",
    ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encodedScript],
    { encoding: "utf8" }
  ).trim();
}

export class WindowsLocalBackend implements PanelBackend {
  constructor(private readonly verbose: boolean) {}

  private get installDir(): string {
    const localAppData = process.env.LOCALAPPDATA;
    if (!localAppData) {
      throw new Error("LOCALAPPDATA is not set; cannot locate the Panel Control installation.");
    }
    return path.join(localAppData, APP_NAME);
  }

  private get electronPath(): string {
    return path.join(
      this.installDir,
      "node_modules",
      "electron",
      "dist",
      "electron.exe"
    );
  }

  private get startupShortcutPath(): string {
    const appData = process.env.APPDATA;
    if (!appData) {
      throw new Error("APPDATA is not set; cannot locate the Startup folder.");
    }
    return path.join(
      appData,
      "Microsoft",
      "Windows",
      "Start Menu",
      "Programs",
      "Startup",
      `${APP_NAME}.lnk`
    );
  }

  private getRunningProcessIds(): number[] {
    if (!fs.existsSync(this.electronPath)) {
      return [];
    }

    const script = `
$electronPath = ${powershellQuote(this.electronPath)}
Get-CimInstance -ClassName Win32_Process -Filter "Name = 'electron.exe'" |
  Where-Object {
    $_.ExecutablePath -and
    [string]::Equals($_.ExecutablePath, $electronPath, [System.StringComparison]::OrdinalIgnoreCase) -and
    $_.CommandLine -and
    $_.CommandLine -notmatch '(?i)(^|\\s)--type='
  } |
  ForEach-Object { $_.ProcessId }
`;
    const output = runPowerShell(script);
    if (!output) {
      return [];
    }
    return output.split(/\r?\n/).map((processId) => {
      const parsed = Number(processId);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new Error(`Invalid process ID returned by Windows: ${processId}`);
      }
      return parsed;
    });
  }

  public log(message: string): void {
    if (this.verbose) {
      process.stderr.write(`[panelctl] ${message}\n`);
    }
  }

  public async start(): Promise<void> {
    if (!fs.existsSync(this.electronPath)) {
      throw new Error(`Panel Control's Electron executable was not found at ${this.electronPath}`);
    }
    if (this.getRunningProcessIds().length > 0) {
      this.log("Panel Control is already running.");
      return;
    }

    this.log(`Launching Panel Control from ${this.installDir}`);
    await new Promise<void>((resolve, reject) => {
      const child = spawn(this.electronPath, [this.installDir], {
        cwd: this.installDir,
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

  public async stop(): Promise<void> {
    const processIds = this.getRunningProcessIds();
    for (const processId of processIds) {
      this.log(`Stopping Panel Control process ${processId}.`);
      execSync(`taskkill.exe /PID ${processId} /T /F`, { stdio: "ignore" });
    }
  }

  public async restart(): Promise<void> {
    await this.stop();
    for (let attempt = 0; attempt < 50; attempt += 1) {
      if (this.getRunningProcessIds().length === 0) {
        await this.start();
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error("Panel Control did not stop in time to restart.");
  }

  public async status(): Promise<StatusResult> {
    const installed = fs.existsSync(this.electronPath);
    const running = installed && this.getRunningProcessIds().length > 0;
    return {
      app: APP_NAME,
      installed: installed ? "yes" : "no",
      active: running ? "active" : "inactive",
      enabled: fs.existsSync(this.startupShortcutPath) ? "enabled" : "disabled",
    };
  }

  public async enable(): Promise<void> {
    if (!fs.existsSync(this.electronPath)) {
      throw new Error(`Panel Control's Electron executable was not found at ${this.electronPath}`);
    }

    const shortcutPath = this.startupShortcutPath;
    const script = `
$startupDirectory = ${powershellQuote(path.dirname(shortcutPath))}
New-Item -ItemType Directory -Path $startupDirectory -Force | Out-Null
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut(${powershellQuote(shortcutPath)})
$shortcut.TargetPath = ${powershellQuote(this.electronPath)}
$shortcut.Arguments = '"' + ${powershellQuote(this.installDir)} + '"'
$shortcut.WorkingDirectory = ${powershellQuote(this.installDir)}
$shortcut.Save()
`;
    runPowerShell(script);
  }

  public async disable(): Promise<void> {
    if (fs.existsSync(this.startupShortcutPath)) {
      fs.unlinkSync(this.startupShortcutPath);
    }
  }

  public async logs(): Promise<never> {
    throw new Error("Following application logs is not supported on Windows.");
  }

  public async install(): Promise<void> {
    throw new Error("On Windows, install Panel Control using install-windows.ps1.");
  }

  public async uninstall(): Promise<void> {
    const uninstaller = path.join(
      process.env.LOCALAPPDATA ?? "",
      "bin",
      "uninstall-windows.ps1"
    );
    if (!fs.existsSync(uninstaller)) {
      throw new Error(`Windows uninstaller not found at ${uninstaller}`);
    }
    await this.stop();
    await this.disable();
    execFileSync(
      "powershell.exe",
      ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", uninstaller],
      { stdio: "inherit" }
    );
  }
}
