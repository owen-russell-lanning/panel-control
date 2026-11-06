# Panel Control

A minimal Electron + TypeScript application scaffold.

## Requirements

- Node.js 20+ and npm

## Getting started

```bash
npm install
npm start
```

`npm start` compiles the TypeScript sources and launches Electron.

## Game FPS

The Game Summary segment is shown only while a recognized Steam game is running. FPS collection uses optional external telemetry tools; they are not bundled or installed by Panel Control.

- Use **Settings → Games** to enable frame monitoring per installed Steam game.
- **Windows:** Install PresentMon and make `PresentMon.exe` available on `PATH`, or set `PRESENTMON_PATH` to its executable. Panel Control starts a process-specific capture for enabled games without changing Steam launch options.
- **Linux:** Install MangoHud. Enabling a game adds a MangoHud wrapper and FPS logging options to its Steam launch options; disabling removes the wrapper while restoring the previous launch options. Fully exit Steam before changing these options so Steam does not overwrite the config update, then restart Steam and relaunch the game. Panel Control reads fresh FPS rows from MangoHud's CSV log.

The segment displays “Unavailable” when the FPS tool is missing, logging is not configured, or no fresh FPS samples are available.

## Remote OS host

The optional Rust host exposes the OS service API from an Arch Linux desktop. Its `OsBackend` trait separates the HTTP protocol from platform-specific operations so a Windows backend can be added without changing the protocol. Start it as the logged-in desktop user so Steam, audio, and desktop-session features can access that user's files and D-Bus session.

Run the host locally with `make run-os-host`, or start it on the trusted LAN with:

```bash
PANEL_CONTROL_OS_HOST_BIND=0.0.0.0:8787 cargo run --release --manifest-path os-hosts/Cargo.toml
```

The host defaults to `127.0.0.1:8787`; set `PANEL_CONTROL_OS_HOST_BIND` to a LAN interface or `0.0.0.0:8787` to accept LAN connections.

Run Panel Control with its built-in local OS backend using `make run`. To connect to the host, use `make run-remote`; it defaults to `http://127.0.0.1:8787`. Set the host IP and port on the command line:

```bash
make run-remote REMOTE_OS_IP=192.168.1.100 REMOTE_OS_PORT=8787
```

You can also override the full URL with `REMOTE_OS_URL`.

Setting `PANEL_CONTROL_REMOTE_OS_URL` selects the remote OS service; without it, Panel Control uses the local OS backend.

This HTTP host has no authentication or encryption and is intended only for a trusted private LAN. Anyone who can reach the host can read telemetry and issue supported control commands. Do not expose the port to the public internet or forward it from a router.

Remote game discovery and MangoHud configuration are handled on the host. FPS sample collection still runs in the Electron process, so remote FPS readings are not available yet.

## Scripts

| Script              | Description                                  |
| ------------------- | -------------------------------------------- |
| `npm run build`     | Compile TypeScript to `dist/`                |
| `npm run typecheck` | Type-check without emitting files           |
| `npm start`         | Build, then run the app                      |

## Project structure

```
index.html        App window entry page
src/
  main.ts         Electron main process
  preload.ts      Preload script (exposes a small, typed API)
  renderer.ts     Renderer entry point
  global.d.ts     Type declarations for the preload API
tsconfig.json     TypeScript configuration
```

## Security defaults

- `contextIsolation` enabled, `nodeIntegration` disabled, renderer sandboxed
- Content-Security-Policy restricting scripts to same-origin
- Renderer talks to the main process only through the API exposed by `preload.ts`

## License

MIT
