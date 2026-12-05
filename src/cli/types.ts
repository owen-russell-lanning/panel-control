export type OutputMode = "text" | "json";

export type PanelCommand =
  | "start"
  | "stop"
  | "restart"
  | "status"
  | "enable"
  | "disable"
  | "logs"
  | "install"
  | "uninstall"
  | "update"
  | "version"
  | "config";

export interface StatusResult {
  app: string;
  installed: "yes" | "no";
  active: string;
  enabled: string;
}

export interface CliConfig {
  host?: string;
  repo?: string;
  output?: OutputMode;
  verbose?: boolean;
}

export interface PanelBackend {
  start(): Promise<void>;
  stop(): Promise<void>;
  restart(): Promise<void>;
  status(): Promise<StatusResult>;
  enable(): Promise<void>;
  disable(): Promise<void>;
  logs(): Promise<never>;
  install(): Promise<void>;
  uninstall(): Promise<void>;
}

export const APP_NAME = "panel-control";
export const SERVICE_NAME = `${APP_NAME}.service`;
