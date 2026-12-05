import * as fs from "fs";
import * as http from "http";
import * as https from "https";
import * as url from "url";

export function fetchJson<T>(requestUrl: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const parsed = url.parse(requestUrl);
    const isHttps = parsed.protocol === "https:";
    const options: http.RequestOptions = {
      hostname: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : undefined,
      path: parsed.path,
      method: "GET",
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "panelctl",
        ...(isHttps ? {} : {}),
      },
    };

    const req = (isHttps ? https : http).request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => {
        data += chunk;
      });
      res.on("end", () => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          try {
            resolve(JSON.parse(data) as T);
          } catch (err) {
            reject(new Error(`Failed to parse JSON response: ${err instanceof Error ? err.message : String(err)}`));
          }
        } else {
          reject(new Error(`HTTP ${res.statusCode}: ${data}`));
        }
      });
    });

    req.on("error", (err) => {
      reject(err);
    });

    req.end();
  });
}

export function downloadFile(requestUrl: string, dest: string, verbose: boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    const log = (msg: string) => {
      if (verbose) {
        process.stderr.write(`[panelctl] ${msg}\n`);
      }
    };

    const parsed = url.parse(requestUrl);
    const isHttps = parsed.protocol === "https:";
    const options: http.RequestOptions = {
      hostname: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : undefined,
      path: parsed.path,
      method: "GET",
      headers: {
        "User-Agent": "panelctl",
      },
    };

    const fileStream = fs.createWriteStream(dest);
    const req = (isHttps ? https : http).request(options, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        // Follow redirect (GitHub asset downloads redirect)
        log(`Redirecting to ${res.headers.location}`);
        fileStream.close();
        fs.unlinkSync(dest);
        resolve(downloadFile(String(res.headers.location), dest, verbose));
        return;
      }

      if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
        fileStream.close();
        fs.unlinkSync(dest);
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }

      res.pipe(fileStream);
      fileStream.on("finish", () => {
        fileStream.close();
        resolve();
      });
      fileStream.on("error", (err) => {
        fileStream.close();
        reject(err);
      });
    });

    req.on("error", (err) => {
      reject(err);
    });

    req.end();
  });
}
