import { spawn } from "node:child_process";
import { existsSync, watch } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import electronPath from "electron";
import esbuild from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(root, "dist");
const srcDir = path.join(root, "src");

const rendererOnlyPattern =
  /^src\/(App\.tsx|renderer\.tsx|global\.d\.ts|styles\.css|components\/|pages\/|segments\/|store\/)/;

let electron;
let restarting = false;
let restartTimer;

const tsc = spawn(
  process.execPath,
  [
    "node_modules/typescript/bin/tsc",
    "-p",
    "tsconfig.json",
    "--watch",
    "--preserveWatchOutput",
  ],
  { cwd: root, stdio: "inherit" }
);

function startElectron() {
  electron = spawn(electronPath, ["."], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, PANEL_DEV: "1" },
  });
  electron.on("exit", () => {
    if (restarting) {
      restarting = false;
      startElectron();
    } else {
      shutdown();
    }
  });
}

function restartElectron() {
  clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    if (!electron || electron.exitCode !== null) {
      startElectron();
      return;
    }
    restarting = true;
    electron.kill();
  }, 700);
}

function shutdown(code = 0) {
  clearTimeout(restartTimer);
  if (electron && electron.exitCode === null) {
    electron.kill();
  }
  if (tsc.exitCode === null) {
    tsc.kill();
  }
  process.exit(code);
}

function waitForMainBuild(attempts = 200) {
  return new Promise((resolve, reject) => {
    const check = () => {
      if (
        existsSync(path.join(distDir, "main.js")) &&
        existsSync(path.join(distDir, "preload.js"))
      ) {
        resolve();
      } else if (attempts-- <= 0) {
        reject(new Error("Timed out waiting for the initial tsc build"));
      } else {
        setTimeout(check, 200);
      }
    };
    check();
  });
}

process.on("SIGINT", () => shutdown());
process.on("SIGTERM", () => shutdown());

const context = await esbuild.context({
  entryPoints: ["src/renderer.tsx"],
  bundle: true,
  outfile: "dist/renderer.bundle.js",
  platform: "browser",
  target: "es2022",
  sourcemap: true,
});
await context.watch();

await waitForMainBuild();

watch(srcDir, { recursive: true }, (_event, filename) => {
  if (filename && rendererOnlyPattern.test(`src/${filename}`)) {
    return;
  }
  restartElectron();
});

startElectron();
