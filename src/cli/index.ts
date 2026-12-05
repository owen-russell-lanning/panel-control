#!/usr/bin/env node
import { loadConfig } from "./config";
import { formatAction, formatConfig, formatStatus } from "./output";
import {
  APP_NAME,
  CliConfig,
  OutputMode,
  PanelCommand,
  PanelBackend,
} from "./types";
import { LocalSystemdBackend } from "./local";
import { RemoteHttpBackend } from "./remote";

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
  config    Show current configuration

Options:
  --host <url>        Remote OS host URL (e.g. http://192.168.1.100:41837)
  --config <path>     Config file path
  --output <mode>     Output mode: text (default) | json
  --verbose           Verbose logging to stderr
  -h, --help          Show this help

Environment:
  PANEL_CONTROL_HOST  Remote OS host URL
  PANELCTL_CONFIG     Config file path

Examples:
  panelctl start
  panelctl --host http://192.168.1.100:41837 status
  PANEL_CONTROL_HOST=http://192.168.1.100:41837 panelctl stop
  panelctl --output json status
`);
}

function parseArgs(
  args: string[]
): {
  host?: string;
  configPath?: string;
  output: OutputMode;
  verbose: boolean;
  command?: PanelCommand;
} {
  let host: string | undefined;
  let configPath: string | undefined;
  let output: OutputMode = "text";
  let verbose = false;

  let i = 0;
  for (; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--host") {
      host = args[++i];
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
  return { host, configPath, output, verbose, command };
}

function resolveConfig(
  parsed: { host?: string; output: OutputMode; verbose: boolean },
  fileConfig: CliConfig
): { host: string | undefined; output: OutputMode; verbose: boolean } {
  return {
    host: parsed.host ?? process.env.PANEL_CONTROL_HOST ?? fileConfig.host,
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

  let backend: PanelBackend;
  if (host) {
    process.stderr.write(`[panelctl] Using remote host: ${host}\n`);
    backend = new RemoteHttpBackend(host, verbose);
  } else {
    process.stderr.write("[panelctl] Using local systemd backend\n");
    backend = new LocalSystemdBackend(verbose);
  }

  try {
    switch (parsed.command) {
      case "start":
        await backend.start();
        console.log(output === "json" ? formatAction("start", output) : `${APP_NAME} started.`);
        break;
      case "stop":
        await backend.stop();
        console.log(output === "json" ? formatAction("stop", output) : `${APP_NAME} stopped.`);
        break;
      case "restart":
        await backend.restart();
        console.log(output === "json" ? formatAction("restart", output) : `${APP_NAME} restarted.`);
        break;
      case "status": {
        const status = await backend.status();
        console.log(formatStatus(status, output));
        break;
      }
      case "enable":
        await backend.enable();
        console.log(`${APP_NAME} enabled.`);
        break;
      case "disable":
        await backend.disable();
        console.log(`${APP_NAME} disabled.`);
        break;
      case "logs":
        await backend.logs();
        break;
      case "install":
        await backend.install();
        break;
      case "uninstall":
        await backend.uninstall();
        break;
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
