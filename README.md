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
- **Linux:** Install MangoHud. Select a Steam user profile in Settings to view and configure that profile's installed games. Monitoring changes only that profile's launch options. Disabling removes the wrapper while restoring the previous launch options. Fully exit Steam before changing these options so Steam does not overwrite the config update, then restart Steam and relaunch the game. Panel Control reads fresh FPS rows from MangoHud's CSV log.

The segment displays “Unavailable” when the FPS tool is missing, logging is not configured, or no fresh FPS samples are available.

## Windows dependencies

On Windows, Panel Control requires **LibreHardwareMonitor** to be installed before it will start. The web server must also be running.
Install LibreHardwareMonitor and make sure its running when the app starts - preferably on startup.
## Remote OS host

The Rust host exposes the OS service API from an Arch Linux or Windows desktop. It is the only OS backend used by Panel Control, apart from the desktop wallpaper, which the Electron main process reads directly. Start it as the logged-in desktop user so Steam, audio, and desktop-session features can access that user's files and session.

For local development, `make run` starts the Rust host and Panel Control together. On Windows, run this from PowerShell to accept connections from the LAN:

```powershell
$env:PANEL_CONTROL_OS_HOST_BIND = "0.0.0.0:41837"
cargo run --release --manifest-path os-hosts/Cargo.toml
```

On Arch Linux, start it on the trusted LAN with:

```bash
PANEL_CONTROL_OS_HOST_BIND=0.0.0.0:41837 cargo run --release --manifest-path os-hosts/Cargo.toml
```

The host defaults to `127.0.0.1:41837`; set `PANEL_CONTROL_OS_HOST_BIND` to a LAN interface or `0.0.0.0:41837` to accept LAN connections.

`make run` connects to the local host at `http://127.0.0.1:41837`. Set the host IP and port to connect to a host on another device:

```bash
make run REMOTE_OS_IP=192.168.1.100 REMOTE_OS_PORT=41837
```

You can also override the full URL with `REMOTE_OS_URL`.

The host can also be started separately with `make run-os-host`.

This HTTP host has no authentication or encryption and is intended only for a trusted private LAN. Anyone who can reach the host can read telemetry and issue supported control commands. Do not expose the port to the public internet or forward it from a router.

Remote game discovery and MangoHud configuration are handled on the host. FPS sample collection still runs in the Electron process, so remote FPS readings are not available yet.

The Windows Rust host reports CPU/memory, fixed disks, Steam games, fullscreen apps, and audio controls. NVIDIA GPU telemetry requires `nvidia-smi`; CPU temperature depends on available ACPI thermal sensors. Music controls are not provided by the Windows backend.

## Scripts

| Script              | Description                                  |
| ------------------- | -------------------------------------------- |
| `npm run build`     | Compile TypeScript to `dist/`                |
| `npm run typecheck` | Type-check without emitting files           |
| `npm start`         | Build, then run the app                      |

## Running as a daemon (Arch Linux)

Panel Control is a GUI Electron app, so it runs as a **systemd user service** (started with your graphical session), not a system service.

### 1. Build and install the app

```bash
npm run build
mkdir -p ~/.local/share/panel-control
cp -r dist index.html node_modules package.json ~/.local/share/panel-control/
```

### 2. Install the systemd user unit

```bash
mkdir -p ~/.config/systemd/user ~/.config/panel-control
cp scripts/arch/panel-control.service ~/.config/systemd/user/
cp scripts/arch/panel-control.environment.example ~/.config/panel-control/environment
# Edit ~/.config/panel-control/environment if Electron cannot find your display.
```

### 3. Enable and start

```bash
systemctl --user daemon-reload
systemctl --user enable --now panel-control.service
systemctl --user status panel-control.service
```

The app will now start automatically when you log into your graphical session and restart if it crashes. Use the tray icon to show/hide the window.

```bash
systemctl --user stop panel-control.service    # stop
systemctl --user disable --now panel-control.service  # stop and disable
journalctl --user -u panel-control.service -f    # view logs
```

### Uninstall

```bash
# Stop, disable, and remove the service + app files
scripts/arch/uninstall-arch.sh

# Also remove config/environment files
scripts/arch/uninstall-arch.sh --purge
```

### CLI (`panelctl`)

The `panelctl` CLI manages the local app (using a systemd user service on
Linux and the installed app plus its login shortcut on Windows) or controls a
remote OS host through its API. Windows log streaming is not supported.
It is written in TypeScript and compiled to `dist/cli/index.js`.

```bash
# Development (from repo root)
node dist/cli/index.js start       # start the daemon
node dist/cli/index.js stop        # stop the daemon
node dist/cli/index.js restart     # restart the daemon
node dist/cli/index.js status      # show service status
node dist/cli/index.js enable      # start on login
node dist/cli/index.js disable     # stop starting on login
node dist/cli/index.js logs        # follow service logs

# Remote control (via OS host HTTP API)
node dist/cli/index.js --host http://192.168.1.100:41837 start
node dist/cli/index.js --host http://192.168.1.100:41837 status
PANEL_CONTROL_HOST=http://192.168.1.100:41837 node dist/cli/index.js stop

# Install / uninstall
node dist/cli/index.js install
node dist/cli/index.js uninstall

# Update to the latest release (downloads from GitHub)
node dist/cli/index.js update
node dist/cli/index.js --repo myorg/panel-control update
PANEL_CONTROL_REPO=myorg/panel-control node dist/cli/index.js update

# Version
node dist/cli/index.js version
node dist/cli/index.js --output json version
```

In release tarballs, `panelctl` is bundled as an executable wrapper at the archive root:

```bash
./panelctl start
./panelctl status
./panelctl --output json status
./panelctl update
./panelctl version
```

## Project structure

```
index.html            App window entry page
src/
  main/               Electron main process & backend services
    main.ts           Electron main entry point
    preload.ts        Preload script (exposes typed API to renderer)
    services/         Main process backend services (system, games, audio, etc.)
  renderer/           React UI layer
    renderer.tsx      Renderer bundle entry point
    App.tsx           Root UI component
    components/       Reusable UI components & dialogs
    pages/            Top-level view pages
    segments/         Dashboard segment definitions & widgets
    store/            Redux Toolkit state slices & hooks
  shared/             Shared modules used by both main & renderer
    types/            TypeScript data models & interfaces
    constants/        Application constants
    utils/            Shared utility helpers
tsconfig.json         TypeScript configuration
```

## Security defaults

- `contextIsolation` enabled, `nodeIntegration` disabled, renderer sandboxed
- Content-Security-Policy restricting scripts to same-origin
- Renderer talks to the main process only through the API exposed by `preload.ts`

## License

MIT
