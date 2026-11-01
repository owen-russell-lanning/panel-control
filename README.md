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
