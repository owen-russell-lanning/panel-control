import { OutputMode } from "./types";

export function jsonStringify(obj: Record<string, string>): string {
  const entries = Object.entries(obj).map(
    ([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`
  );
  return `{${entries.join(",")}}`;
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
  return `${status.app}: ${status.active} (service ${status.enabled})`;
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
