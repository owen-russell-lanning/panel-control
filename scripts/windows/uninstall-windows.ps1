#!/usr/bin/env pwsh
# Uninstall Panel Control from Windows.
#
# Stops/disables the panel-control service, removes the installed app files,
# and (optionally) removes the config/environment files.
#
# Usage: .\uninstall-windows.ps1 [--purge] [--no-stop] [--no-reload] [-h|--help]

# Set strict error handling
$ErrorActionPreference = "Stop"

# --- Helper: show help ---

function show-help {
  $helpText = @"
Usage: .\uninstall-windows.ps1 [--purge] [--no-stop] [--no-reload] [-h|--help]

Options:
  --purge        Also remove config files (~$env:APPDATA\panel-control)
  --no-stop      Do not stop/disable the service before uninstalling
  --no-reload    Do not reload service after uninstalling
  -h, --help     Show this help
"@
  Write-Host $helpText
}

# --- Parse parameters ---

$purge = $false
$noStop = $false
$noReload = $false

# Simple param parsing using if/elseif
$argStr = (-join $args)
if ($argStr -match "--purge") { $purge = $true }
if ($argStr -match "--no-stop") { $noStop = $true }
if ($argStr -match "--no-reload") { $noReload = $true }
if ($argStr -match "-h") { show-help; exit 0 }
if ($argStr -match "--help") { show-help; exit 0 }

# --- Set variables ---

$appName = "panel-control"
$installDir = Join-Path $env:LOCALAPPDATA $appName
$binDir = Join-Path $env:LOCALAPPDATA "bin"
$envDir = Join-Path $env:APPDATA $appName
$envFile = Join-Path $envDir "environment"
$serviceName = "$appName.service"
$cliCmd = Join-Path $binDir "panelctl.cmd"
$startupShortcut = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Startup\panel-control.lnk"

Write-Host "==> Panel Control Windows uninstaller"

# --- Stop and disable service (if not --no-stop) ---

if ($noStop -eq $false) {
  $scQuery = & sc.exe query $serviceName 2>$null
  if ($LASTEXITCODE -eq 0 -and $scQuery -match "RUNNING") {
    Write-Host "==> Stopping and disabling $serviceName..."
    & sc.exe stop $serviceName 2>$null
    & sc.exe config $serviceName start= demand 2>$null
  }
  else {
    Write-Host "==> $serviceName is not installed as a Windows service."
  }
}
else {
  Write-Host "==> Skipping stop/disable (--no-stop)."
}

# --- Remove service ---

Write-Host "==> Removing service: $serviceName"
$scQuery = & sc.exe query $serviceName 2>$null
if ($LASTEXITCODE -eq 0 -and $scQuery -match "OK") {
  & sc.exe delete $serviceName 2>$null
  Write-Host "    removed."
}
else {
  Write-Host "    not found, skipping."
}

# --- Remove app files ---

Write-Host "==> Removing app files: $installDir"
if (Test-Path $installDir) {
  Remove-Item -Recurse -Force -Path $installDir
  Write-Host "    removed."
}
else {
  Write-Host "    not found, skipping."
}

# --- Remove panelctl CLI ---

Write-Host "==> Removing panelctl CLI: $cliCmd"
if (Test-Path $cliCmd) {
  Remove-Item -Force -Path $cliCmd
  Write-Host "    removed."
}
else {
  Write-Host "    not found, skipping."
}

# --- Remove startup shortcut ---

Write-Host "==> Removing startup shortcut: $startupShortcut"
if (Test-Path $startupShortcut) {
  Remove-Item -Force -Path $startupShortcut
  Write-Host "    removed."
}
else {
  Write-Host "    not found, skipping."
}

# --- Purge config files (if --purge) ---

if ($purge -eq $true) {
  Write-Host "==> Removing config dir (--purge): $envDir"
  if (Test-Path $envDir) {
    Remove-Item -Recurse -Force -Path $envDir
    Write-Host "    removed."
  }
  else {
    Write-Host "    not found, skipping."
  }
}
else {
  Write-Host "==> Leaving config dir intact ($envDir)."
  Write-Host "    Re-run with --purge to remove it."
}

# --- Reload service daemon (if --no-reload not specified) ---

if ($noReload -eq $false) {
  Write-Host "==> Refreshing service configuration..."
  & sc.exe query $serviceName 2>$null | Out-Null
}
else {
  Write-Host "==> Skipping daemon reload (--no-reload)."
}

Write-Host ""
Write-Host "==> Done."
Write-Host "    Manage remaining service (if any):"
Write-Host "      sc.exe query $serviceName"
Write-Host "      sc.exe start $serviceName"
Write-Host "      sc.exe stop $serviceName"