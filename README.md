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
