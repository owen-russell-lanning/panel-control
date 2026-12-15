#!/usr/bin/env node
import { loadConfig } from "./config";
import { formatAction, formatConfig, formatStatus, formatVersion, getVersion } from "./output";
import {
  APP_NAME,
  CliConfig,
  OutputMode,
  PanelCommand,
  PanelBackend,
} from "./types";
import { LocalSystemdBackend, WindowsLocalBackend } from "./local";
import { RemoteHttpBackend } from "./remote";
import { update } from "./update";

const DEFAULT_REPO = "owen-russell-lanning/panel-control";

function getLocalBackend(verbose: boolean): PanelBackend {
  return process.platform === "win32"
    ? new WindowsLocalBackend(verbose)
    : new LocalSystemdBackend(verbose);
}

function usage(): void {
  console.log(`
Usage: panelctl [options] <command>

Commands:
  start     Start Panel Control
  stop      Stop Panel Control
  restart   Restart Panel Control
  status    Show Panel Control status
  enable    Enable auto-start on login (local only)
  disable   Disable auto-start on login (local only)
  logs      Follow service logs (local only)
  install   Install Panel Control as a daemon (local only)
  uninstall Uninstall Panel Control daemon (local only)
  update    Download and install the latest release (local only)
  version   Show Panel Control CLI version
  config    Show current configuration

Options:
  --host <url>        Remote OS host URL (e.g. http://192.168.1.100:41837)
  --repo <owner/repo> GitHub repository for updates (default: ${DEFAULT_REPO})
  --config <path>     Config file path
  --output <mode>     Output mode: text (default) | json
  --verbose           Verbose logging to stderr
  -h, --help          Show this help

Environment:
  PANEL_CONTROL_HOST  Remote OS host URL
  PANEL_CONTROL_REPO  GitHub repository for updates
  PANELCTL_CONFIG     Config file path

Examples:
  panelctl start
  panelctl --host http://192.168.1.100:41837 status
  PANEL_CONTROL_HOST=http://192.168.1.100:41837 panelctl stop
  panelctl --output json status
  panelctl --repo myorg/panel-control update
`);
}

function parseArgs(
  args: string[]
): {
  host?: string;
  repo?: string;
  configPath?: string;
  output: OutputMode;
  verbose: boolean;
  command?: PanelCommand;
} {
  let host: string | undefined;
  let repo: string | undefined;
  let configPath: string | undefined;
  let output: OutputMode = "text";
  let verbose = false;

  let i = 0;
  for (; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--host") {
      host = args[++i];
    } else if (arg === "--repo") {
      repo = args[++i];
    } else if (arg === "--config") {
      configPath = args[++i];
    } else if (arg === "--output") {
      output = args[++i] as OutputMode;
    } else if (arg === "--verbose") {
      verbose = true;
    } else if (arg === "-h" || arg === "--help") {
      usage();
      process.exit(0);
    } else {
      break;
    }
  }

  const command = args[i] as PanelCommand | undefined;
  return { host, repo, configPath, output, verbose, command };
}

function resolveConfig(
  parsed: {
    host?: string;
    repo?: string;
    output: OutputMode;
    verbose: boolean;
  },
  fileConfig: CliConfig
): {
  host: string | undefined;
  repo: string;
  output: OutputMode;
  verbose: boolean;
} {
  return {
    host: parsed.host ?? process.env.PANEL_CONTROL_HOST ?? fileConfig.host,
    repo:
      parsed.repo ??
      process.env.PANEL_CONTROL_REPO ??
      fileConfig.repo ??
      DEFAULT_REPO,
    output:
      parsed.output !== "text"
        ? parsed.output
        : fileConfig.output ?? "text",
    verbose: parsed.verbose || Boolean(fileConfig.verbose),
  };
}

async function main(): Promise<void> {
  const parsed = parseArgs(process.argv.slice(2));

  if (!parsed.command) {
    usage();
    process.exit(1);
  }

  const fileConfig = loadConfig(parsed.configPath);
  const { host, output, verbose } = resolveConfig(parsed, fileConfig);
  const repo = parsed.repo ?? process.env.PANEL_CONTROL_REPO ?? DEFAULT_REPO;

  try {
    switch (parsed.command) {
      case "start": {
        if (host) {
          await new RemoteHttpBackend(host, verbose).start();
        } else {
          await getLocalBackend(verbose).start();
        }
        console.log(output === "json" ? formatAction("start", output) : `${APP_NAME} started.`);
        break;
      }
      case "stop": {
        const backend = host
          ? new RemoteHttpBackend(host, verbose)
          : getLocalBackend(verbose);
        await backend.stop();
        console.log(output === "json" ? formatAction("stop", output) : `${APP_NAME} stopped.`);
        break;
      }
      case "restart": {
        const backend = host
          ? new RemoteHttpBackend(host, verbose)
          : getLocalBackend(verbose);
        await backend.restart();
        console.log(output === "json" ? formatAction("restart", output) : `${APP_NAME} restarted.`);
        break;
      }
      case "status": {
        const backend = host
          ? new RemoteHttpBackend(host, verbose)
          : getLocalBackend(verbose);
        const status = await backend.status();
        console.log(formatStatus(status, output));
        break;
      }
      case "enable": {
        const backend = getLocalBackend(verbose);
        await backend.enable();
        console.log(`${APP_NAME} enabled.`);
        break;
      }
      case "disable": {
        const backend = getLocalBackend(verbose);
        await backend.disable();
        console.log(`${APP_NAME} disabled.`);
        break;
      }
      case "logs": {
        const backend = getLocalBackend(verbose);
        await backend.logs();
        break;
      }
      case "install": {
        const backend = getLocalBackend(verbose);
        await backend.install();
        break;
      }
      case "uninstall": {
        const backend = getLocalBackend(verbose);
        await backend.uninstall();
        break;
      }
      case "update": {
        await update(repo, verbose);
        break;
      }
      case "version": {
        console.log(formatVersion(getVersion(), output));
        break;
      }
      case "config": {
        console.log(
          formatConfig({ host, output, verbose }, output)
        );
        break;
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`ERROR: ${message}\n`);
    process.exit(1);
  }
}

main().catch((err) => {
  process.stderr.write(`FATAL: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
