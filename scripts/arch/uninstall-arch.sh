#!/usr/bin/env bash
set -euo pipefail

# Uninstall Panel Control from an Arch Linux systemd user service daemon.
#
# Stops/disables the panel-control.service user unit, removes the installed
# app files, and (optionally) removes the config/environment files.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

APP_NAME="panel-control"
INSTALL_DIR="$HOME/.local/share/$APP_NAME"
BIN_DIR="$HOME/.local/bin"
PANELCTL_BIN="$BIN_DIR/panelctl"
UNIT_DIR="$HOME/.config/systemd/user"
ENV_DIR="$HOME/.config/$APP_NAME"
ENV_FILE="$ENV_DIR/environment"
UNIT_FILE="$UNIT_DIR/$APP_NAME.service"

PURGE=0
NO_STOP=0
NO_RELOAD=0

usage() {
  cat <<EOF
Usage: $0 [--purge] [--no-stop] [--no-reload]

Options:
  --purge        Also remove config files (~/.config/$APP_NAME)
  --no-stop      Do not stop/disable the service before uninstalling
  --no-reload    Do not reload systemd user daemon after uninstalling
  -h, --help     Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --purge)     PURGE=1; shift ;;
    --no-stop)   NO_STOP=1; shift ;;
    --no-reload) NO_RELOAD=1; shift ;;
    -h|--help)   usage; exit 0 ;;
    *)           echo "Unknown option: $1" >&2; usage; exit 1 ;;
  esac
done

echo "==> Panel Control Arch uninstaller"

if systemctl --user list-unit-files "$APP_NAME.service" 2>/dev/null | grep -q "$APP_NAME.service"; then
  if [[ $NO_STOP -eq 0 ]]; then
    echo "==> Stopping and disabling $APP_NAME.service..."
    systemctl --user disable --now "$APP_NAME.service" 2>/dev/null || true
  else
    echo "==> Skipping stop/disable (--no-stop)."
  fi
else
  echo "==> $APP_NAME.service is not installed as a user unit."
fi

echo "==> Removing unit file: $UNIT_FILE"
if [[ -f "$UNIT_FILE" ]]; then
  rm -f "$UNIT_FILE"
  echo "    removed."
else
  echo "    not found, skipping."
fi

echo "==> Removing app files: $INSTALL_DIR"
if [[ -d "$INSTALL_DIR" ]]; then
  rm -rf "$INSTALL_DIR"
  echo "    removed."
else
  echo "    not found, skipping."
fi

echo "==> Removing panelctl CLI: $PANELCTL_BIN"
if [[ -f "$PANELCTL_BIN" ]]; then
  rm -f "$PANELCTL_BIN"
  echo "    removed."
else
  echo "    not found, skipping."
fi

if [[ $PURGE -eq 1 ]]; then
  echo "==> Removing config dir (--purge): $ENV_DIR"
  if [[ -d "$ENV_DIR" ]]; then
    rm -rf "$ENV_DIR"
    echo "    removed."
  else
    echo "    not found, skipping."
  fi
else
  echo "==> Leaving config dir intact ($ENV_DIR)."
  echo "    Re-run with --purge to remove it."
fi

if [[ $NO_RELOAD -eq 0 ]]; then
  echo "==> Reloading systemd user daemon..."
  systemctl --user daemon-reload 2>/dev/null || true
else
  echo "==> Skipping daemon reload (--no-reload)."
fi

echo
echo "==> Done."
echo "    Manage remaining service (if any):"
echo "      systemctl --user status $APP_NAME.service"
echo "      systemctl --user start $APP_NAME.service"
