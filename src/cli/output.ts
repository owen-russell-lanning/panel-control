import * as fs from "fs";
import * as path from "path";
import { OutputMode } from "./types";

export function jsonStringify(obj: Record<string, string>): string {
  const entries = Object.entries(obj).map(
    ([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`
  );
  return `{${entries.join(",")}}`;
}

const PACKAGE_CANDIDATES = [
  // Installed: cli/index.js -> ../package.json (install root)
  path.join(__dirname, "..", "package.json"),
  // Release bundle: cli/index.js -> ../app/package.json
  path.join(__dirname, "..", "app", "package.json"),
  // Dev: dist/cli/index.js -> ../../package.json
  path.join(__dirname, "..", "..", "package.json"),
  // CWD fallback
  path.join(process.cwd(), "package.json"),
];

export function getVersion(): string {
  for (const candidate of PACKAGE_CANDIDATES) {
    try {
      const pkg = JSON.parse(fs.readFileSync(candidate, "utf8"));
      if (pkg.version) {
        return pkg.version as string;
      }
    } catch {
      // try next
    }
  }
  return "unknown";
}

export function formatVersion(version: string, mode: OutputMode): string {
  if (mode === "json") {
    return jsonStringify({ app: "panel-control", version });
  }
  return `panel-control v${version}`;
}

export function formatStatus(
  status: { app: string; installed: string; active: string; enabled: string },
  mode: OutputMode
): string {
  if (mode === "json") {
    return jsonStringify({
      app: status.app,
      installed: status.installed,
      active: status.active,
      enabled: status.enabled,
    });
  }
  if (status.installed === "no") {
    return `${status.app} is not installed.`;
  }
  return `${status.app}: ${status.active} (autostart ${status.enabled})`;
}

export function formatAction(
  action: string,
  mode: OutputMode
): string {
  if (mode === "json") {
    return jsonStringify({ action, status: "ok" });
  }
  return `${action.charAt(0).toUpperCase() + action.slice(1)}ed.`;
}

export function formatConfig(
  config: { host?: string; output: OutputMode; verbose: boolean },
  mode: OutputMode
): string {
  if (mode === "json") {
    return jsonStringify({
      host: config.host ?? "",
      output: config.output,
      verbose: String(config.verbose),
    });
  }
  return [
    "Panel Control CLI configuration:",
    `  host:    ${config.host ?? "<none>"}`,
    `  output:  ${config.output}`,
    `  verbose: ${config.verbose}`,
  ].join("\n");
}
