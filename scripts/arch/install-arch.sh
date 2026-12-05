#!/usr/bin/env bash
set -euo pipefail

# Install Panel Control as an Arch Linux systemd user service daemon.
#
# Looks for a pre-built `dist/` in the same folder as this script. If found,
# it installs that directly (no npm/node required on the target machine).
# Otherwise it builds from the repo root.
#
# This must be a *user* service because Panel Control is a GUI app that needs
# your display/session for its window and tray icon.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

APP_NAME="panel-control"
INSTALL_DIR="$HOME/.local/share/$APP_NAME"
BIN_DIR="$HOME/.local/bin"
PANELCTL_BIN="$BIN_DIR/panelctl"
UNIT_DIR="$HOME/.config/systemd/user"
ENV_DIR="$HOME/.config/$APP_NAME"
ENV_FILE="$ENV_DIR/environment"
UNIT_FILE="$UNIT_DIR/$APP_NAME.service"

# Required items to copy into the install dir.
REQUIRED_ITEMS=(dist index.html node_modules package.json)

usage() {
  cat <<EOF
Usage: $0 [--skip-build] [--no-start]

Options:
  --skip-build   Skip npm install/build; assumes dist/ is available (next to
                 this script or in the repo root)
  --no-start     Install the unit but do not enable/start the service
  -h, --help     Show this help
EOF
}

SKIP_BUILD=0
NO_START=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-build) SKIP_BUILD=1; shift ;;
    --no-start)   NO_START=1; shift ;;
    -h|--help)    usage; exit 0 ;;
    *)            echo "Unknown option: $1" >&2; usage; exit 1 ;;
  esac
done

echo "==> Panel Control Arch installer"
echo "    Install to:  $INSTALL_DIR"

# Determine the source directory for app files.
# Prefer a pre-built app tree sitting next to this script (foreign-machine
# install: app/dist/, app/index.html, app/node_modules, app/package.json).
# Only use it if ALL required items are present; otherwise fall back to the
# repo root and build.
SOURCE_DIR="$REPO_ROOT"
if [[ -d "$SCRIPT_DIR/app" ]]; then
  all_present=1
  for item in "${REQUIRED_ITEMS[@]}"; do
    if [[ ! -e "$SCRIPT_DIR/app/$item" ]]; then
      all_present=0
      break
    fi
  done
  if [[ $all_present -eq 1 ]]; then
    SOURCE_DIR="$SCRIPT_DIR/app"
    SKIP_BUILD=1
    echo "    Source:      $SOURCE_DIR (pre-built app tree next to script)"
  else
    echo "    Note:        app/ next to script is incomplete; falling back to repo root"
  fi
fi

if [[ $SOURCE_DIR == "$REPO_ROOT" ]]; then
  echo "    Source:      $SOURCE_DIR (repo root)"
fi

cd "$SOURCE_DIR"

if [[ $SKIP_BUILD -eq 0 ]]; then
  if [[ ! -f package.json ]]; then
    echo "ERROR: package.json not found in $SOURCE_DIR" >&2
    exit 1
  fi

  echo "==> Installing npm dependencies..."
  npm install

  echo "==> Building app..."
  npm run build
fi

# Verify all required items exist before copying.
echo "==> Verifying required source items..."
for item in "${REQUIRED_ITEMS[@]}"; do
  if [[ ! -e "$SOURCE_DIR/$item" ]]; then
    echo "ERROR: required item '$item' not found in $SOURCE_DIR" >&2
    exit 1
  fi
done

# Locate the Electron executable to use in the unit file.
# Prefer the real ELF binary (no symlink / node-on-PATH dependency).
ELECTRON_BIN=""
if [[ -x "$SOURCE_DIR/node_modules/electron/dist/electron" ]]; then
  ELECTRON_BIN="$INSTALL_DIR/node_modules/electron/dist/electron"
elif [[ -e "$SOURCE_DIR/node_modules/.bin/electron" ]]; then
  ELECTRON_BIN="$INSTALL_DIR/node_modules/.bin/electron"
else
  echo "ERROR: could not locate the Electron executable in $SOURCE_DIR" >&2
  exit 1
fi

echo "==> Installing app files to $INSTALL_DIR..."
rm -rf "$INSTALL_DIR"
mkdir -p "$INSTALL_DIR"

for item in "${REQUIRED_ITEMS[@]}"; do
  echo "    copying $item..."
  cp -r "$SOURCE_DIR/$item" "$INSTALL_DIR/"
done

# Re-verify the Electron executable landed in the install dir.
if [[ ! -x "$ELECTRON_BIN" ]]; then
  echo "ERROR: Electron executable not executable after install: $ELECTRON_BIN" >&2
  exit 1
fi

echo "==> Installing panelctl CLI to $BIN_DIR..."
mkdir -p "$BIN_DIR"

# Locate the compiled CLI files.
# Release bundle layout: scripts/arch/cli/
# Dev layout (repo root): dist/cli/
CLI_SRC=""
if [[ -d "$SCRIPT_DIR/cli" ]]; then
  CLI_SRC="$SCRIPT_DIR/cli"
elif [[ -d "$SOURCE_DIR/dist/cli" ]]; then
  CLI_SRC="$SOURCE_DIR/dist/cli"
fi

if [[ -n "$CLI_SRC" && -d "$CLI_SRC" ]]; then
  mkdir -p "$INSTALL_DIR/cli"
  cp -r "$CLI_SRC"/* "$INSTALL_DIR/cli/"
  cat > "$PANELCTL_BIN" <<WRAPPER
#!/usr/bin/env bash
exec node "$INSTALL_DIR/cli/index.js" "\$@"
WRAPPER
  chmod +x "$PANELCTL_BIN"
  echo "    panelctl installed at $PANELCTL_BIN"
else
  echo "    WARNING: CLI files not found; panelctl CLI not installed"
fi

# Also install uninstall script next to panelctl so `panelctl uninstall` can find it.
if [[ -f "$SCRIPT_DIR/uninstall-arch.sh" ]]; then
  cp "$SCRIPT_DIR/uninstall-arch.sh" "$BIN_DIR/uninstall-arch.sh"
  chmod +x "$BIN_DIR/uninstall-arch.sh"
  echo "    uninstall script installed at $BIN_DIR/uninstall-arch.sh"
fi

echo "==> Creating runtime directories..."
mkdir -p "$UNIT_DIR" "$ENV_DIR"

echo "==> Writing systemd user unit..."
cat > "$UNIT_FILE" <<UNIT
[Unit]
Description=Panel Control desktop panel
After=graphical-session.target
Wants=graphical-session.target

[Service]
Type=simple
WorkingDirectory=$INSTALL_DIR
ExecStart=$ELECTRON_BIN .
EnvironmentFile=-$ENV_FILE
Restart=on-failure
RestartSec=5

[Install]
WantedBy=graphical-session.target
UNIT

echo "==> Writing environment file (if missing)..."
if [[ ! -f "$ENV_FILE" ]]; then
  cat > "$ENV_FILE" <<ENV
# Panel Control systemd user service environment.
# Uncomment if Electron cannot find your display when launched by systemd:
# DISPLAY=:0
# WAYLAND_DISPLAY=wayland-0
ENV
else
  echo "    $ENV_FILE already exists, leaving unchanged."
fi

echo "==> Reloading systemd user daemon..."
systemctl --user daemon-reload

if [[ $NO_START -eq 0 ]]; then
  echo "==> Enabling and starting $APP_NAME.service..."
  systemctl --user enable --now "$APP_NAME.service"
  echo
  echo "==> Status:"
  systemctl --user status "$APP_NAME.service" --no-pager -l || true
else
  echo "==> Skipping start (--no-start)."
  echo "    To start later: systemctl --user enable --now $APP_NAME.service"
fi

echo
echo "==> Done."
echo "    Manage with:"
echo "      systemctl --user status $APP_NAME.service"
echo "      systemctl --user stop $APP_NAME.service"
echo "      systemctl --user restart $APP_NAME.service"
echo "      journalctl --user -u $APP_NAME.service -f"
echo
echo "    App files: $INSTALL_DIR"
echo "    Unit file: $UNIT_FILE"
echo "    Env file:  $ENV_FILE"
echo "    Electron:  $ELECTRON_BIN"
