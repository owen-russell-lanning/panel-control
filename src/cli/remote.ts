import * as http from "http";
import * as url from "url";
import { PanelBackend, StatusResult } from "./types";

export class RemoteHttpBackend implements PanelBackend {
  constructor(
    private readonly host: string,
    private readonly verbose: boolean
  ) {}

  private request(path: string, method: "GET" | "POST", body?: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const parsed = url.parse(`${this.host.replace(/\/$/, "")}${path}`);
      const options: http.RequestOptions = {
        hostname: parsed.hostname,
        port: parsed.port ? Number(parsed.port) : undefined,
        path: parsed.path,
        method,
        headers: method === "POST" ? { "Content-Type": "application/json" } : {},
      };

      const req = http.request(options, (res) => {
        let data = "";
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () => {
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            resolve(data);
          } else {
            reject(new Error(`HTTP ${res.statusCode}: ${data}`));
          }
        });
      });

      req.on("error", (err) => {
        reject(err);
      });

      if (body) {
        req.write(body);
      }
      req.end();
    });
  }

  async start(): Promise<void> {
    await this.request("/os/panel-control/start", "POST");
  }

  async stop(): Promise<void> {
    await this.request("/os/panel-control/stop", "POST");
  }

  async restart(): Promise<void> {
    await this.request("/os/panel-control/restart", "POST");
  }

  async status(): Promise<StatusResult> {
    const body = await this.request("/os/panel-control/status", "GET");
    try {
      const parsed = JSON.parse(body);
      return {
        app: parsed.app ?? "panel-control",
        installed: parsed.installed ?? "no",
        active: parsed.active ?? "unknown",
        enabled: parsed.enabled ?? "unknown",
      };
    } catch {
      return {
        app: "panel-control",
        installed: "no",
        active: "unknown",
        enabled: "unknown",
      };
    }
  }

  async enable(): Promise<void> {
    throw new Error("enable is not supported for remote hosts");
  }

  async disable(): Promise<void> {
    throw new Error("disable is not supported for remote hosts");
  }

  async logs(): Promise<never> {
    throw new Error("logs is not supported for remote hosts");
  }

  async install(): Promise<void> {
    throw new Error("install is not supported for remote hosts");
  }

  async uninstall(): Promise<void> {
    throw new Error("uninstall is not supported for remote hosts");
  }
}
