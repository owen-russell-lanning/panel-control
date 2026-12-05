import * as fs from "fs";
import * as path from "path";
import { CliConfig, OutputMode } from "./types";

const CONFIG_FILES = [
  "${PANELCTL_CONFIG:-}",
  path.join(process.env.HOME ?? "", ".config", "panel-control", "panelctl.conf"),
  "/etc/panelctl.conf",
];

function parseConfigContent(content: string): CliConfig {
  const config: CliConfig = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (key === "host") config.host = value;
    else if (key === "repo") config.repo = value;
    else if (key === "output") config.output = value as OutputMode;
    else if (key === "verbose") config.verbose = value === "true";
  }
  return config;
}

export function loadConfig(configPath?: string): CliConfig {
  if (configPath) {
    try {
      return parseConfigContent(fs.readFileSync(configPath, "utf8"));
    } catch {
      return {};
    }
  }

  for (const file of CONFIG_FILES) {
    const resolved = process.env.PANELCTL_CONFIG ?? file;
    if (!resolved || !fs.existsSync(resolved)) continue;
    try {
      return parseConfigContent(fs.readFileSync(resolved, "utf8"));
    } catch {
      // try next
    }
  }
  return {};
}
