#!/usr/bin/env pwsh
# Install Panel Control on Windows.
#
# Looks for a pre-built `dist/` in the same folder as this script. If found,
# it installs that directly (no npm/node required on the target machine).
# Otherwise it builds from the repo root.
#
# This installs Panel Control as a Windows service (via sc.exe) with a
# startup shortcut fallback for GUI display compatibility.
#
# Usage: .\install-windows.ps1 [--skip-build] [--no-start] [-h|--help]

# Set strict error handling
$ErrorActionPreference = "Stop"

# --- Helper: show help ---

function show-help {
  $helpText = @"
Usage: .\install-windows.ps1 [--skip-build] [--no-start] [-h|--help]

Options:
  --skip-build   Skip npm install/build; assumes dist/ is available (next to
                 this script or in the repo root)
  --no-start     Install the service but do not enable/start it
  -h, --help     Show this help
"@
  Write-Host $helpText
}

# --- Parse parameters ---

$skipBuild = $false
$noStart = $false

# Simple param parsing using if/elseif
$argStr = (-join $args)
if ($argStr -match "--skip-build") { $skipBuild = $true }
if ($argStr -match "--no-start") { $noStart = $true }
if ($argStr -match "-h") { show-help; exit 0 }
if ($argStr -match "--help") { show-help; exit 0 }

# --- Determine script location and repo root ---

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$repoRoot = Split-Path -Parent $scriptDir
$appName = "panel-control"

# --- Directory setup (Windows equivalents) ---

$installDir = Join-Path $env:LOCALAPPDATA $appName
$binDir = Join-Path $env:LOCALAPPDATA "bin"
$envDir = Join-Path $env:APPDATA $appName
$envFile = Join-Path $envDir "environment"
$serviceName = "$appName.service"

Write-Host "==> Panel Control Windows installer"
Write-Host "    Install to:  $installDir"

# --- Determine source directory for app files ---

$sourceDir = $repoRoot
$allPresent = $true

if (Test-Path (Join-Path $scriptDir "app")) {
  $requiredItems = "dist", "index.html", "node_modules", "package.json"
  foreach ($item in $requiredItems) {
    if (-not (Test-Path (Join-Path (Join-Path $scriptDir "app") $item))) {
      $allPresent = $false
      break
    }
  }
  if ($allPresent) {
    $sourceDir = Join-Path $scriptDir "app"
    $skipBuild = $true
    Write-Host "    Source:      $sourceDir (pre-built app tree next to script)"
  }
  else {
    Write-Host "    Note:        app/ next to script is incomplete; falling back to repo root"
  }
}

if ($sourceDir -eq $repoRoot) {
  Write-Host "    Source:      $sourceDir (repo root)"
}

# --- Build phase (if needed) ---

if ($skipBuild -eq $false) {
  if (-not (Test-Path (Join-Path $sourceDir "package.json"))) {
    Write-Error "ERROR: package.json not found in $sourceDir"
    exit 1
  }

  Write-Host "==> Installing npm dependencies..."
  npm install

  Write-Host "==> Building app..."
  npm run build
}

# --- Verify required source items exist ---

Write-Host "==> Verifying required source items..."
foreach ($item in "dist", "index.html", "node_modules", "package.json") {
  if (-not (Test-Path (Join-Path $sourceDir $item))) {
    Write-Error "ERROR: required item '$item' not found in $sourceDir"
    exit 1
  }
}

# --- Locate Electron executable ---

$electronBin = ""
$preferred = Join-Path $sourceDir "node_modules\electron\dist\electron.exe"
$fallback = Join-Path $sourceDir "node_modules\.bin\electron.exe"

if (Test-Path $preferred) {
  $electronBin = $preferred
}
elseif (Test-Path $fallback) {
  $electronBin = $fallback
}
else {
  Write-Error "ERROR: could not locate the Electron executable in $sourceDir"
  exit 1
}

# --- Install app files to INSTALL_DIR ---

Write-Host "==> Installing app files to $installDir..."
Remove-Item -Recurse -Force -Path $installDir -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path $installDir -Force | Out-Null

foreach ($item in "dist", "index.html", "node_modules", "package.json") {
  Write-Host "    copying $item..."
  Copy-Item -Path (Join-Path $sourceDir $item) -Destination (Join-Path $installDir $item) -Recurse -Force
}

# Re-verify the Electron executable landed in the install dir
$electronCheck = Join-Path $installDir "node_modules\electron\dist\electron.exe"
if (-not (Test-Path $electronCheck)) {
  Write-Error "ERROR: Electron executable not executable after install: $electronCheck"
  exit 1
}

# --- Install panelctl CLI ---

Write-Host "==> Installing panelctl CLI to $binDir..."
New-Item -ItemType Directory -Path $binDir -Force | Out-Null

# Determine CLI source directory
# Release: scripts/windows/cli/ ; Dev: $sourceDir/dist/cli/
$cliSrc = ""
if (Test-Path (Join-Path $scriptDir "cli")) {
  $cliSrc = Join-Path $scriptDir "cli"
}
elseif (Test-Path (Join-Path $sourceDir "dist/cli")) {
  $cliSrc = Join-Path $sourceDir "dist/cli"
}

if ($cliSrc -and (Test-Path $cliSrc)) {
  # Copy CLI files to install dir/cli
  New-Item -ItemType Directory -Path (Join-Path $installDir "cli") -Force | Out-Null
  Copy-Item -Path (Join-Path $cliSrc "*") -Destination (Join-Path $installDir "cli") -Recurse -Force

  # Create .cmd wrapper at $binDir\panelctl.cmd
  $wrapperPath = Join-Path $binDir "panelctl.cmd"
  $wrapperContent = "@echo off`r`nnode `"$installDir\cli\index.js`" %*`r`n"
  if (Test-Path $wrapperPath) {
    Set-ItemProperty -Path $wrapperPath -Name IsReadOnly -Value $false
  }
  [System.IO.File]::WriteAllText($wrapperPath, $wrapperContent)

  Write-Host "    panelctl installed at $wrapperPath"

  $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
  $binPathAlreadyPresent = $false
  foreach ($pathEntry in ($userPath -split ";")) {
    if (-not [string]::IsNullOrWhiteSpace($pathEntry) -and
      [string]::Equals($pathEntry.TrimEnd("\"), $binDir.TrimEnd("\"), [StringComparison]::OrdinalIgnoreCase)) {
      $binPathAlreadyPresent = $true
      break
    }
  }

  if (-not $binPathAlreadyPresent) {
    if ([string]::IsNullOrWhiteSpace($userPath)) {
      $userPath = $binDir
    }
    else {
      $userPath = "$($userPath.TrimEnd(';'));$binDir"
    }
    [Environment]::SetEnvironmentVariable("Path", $userPath, "User")
    Write-Host "    Added $binDir to your user PATH."
  }
  else {
    Write-Host "    $binDir is already in your user PATH."
  }
}
else {
  Write-Host "    WARNING: CLI files not found; panelctl CLI not installed"
}

$uninstallerSource = Join-Path $scriptDir "uninstall-windows.ps1"
if (Test-Path $uninstallerSource) {
  Copy-Item -Path $uninstallerSource -Destination (Join-Path $binDir "uninstall-windows.ps1") -Force
}

# --- Create runtime directories for service ---

Write-Host "==> Creating runtime directories..."
$servicesDir = Join-Path $installDir "services"
New-Item -ItemType Directory -Path $servicesDir -Force | Out-Null

# --- Write environment file ---

Write-Host "==> Writing environment file (if missing)..."
New-Item -ItemType Directory -Path $envDir -Force | Out-Null
if (-not (Test-Path $envFile)) {
  $envContent = @"
# Panel Control Windows environment.
# If Electron cannot find your display when launched by a service/task:
# DISPLAY=:0
# WAYLAND_DISPLAY=wayland-0
"@
  $envContent | Set-Content -Path $envFile -Encoding utf8
}
else {
  Write-Host "    $envFile already exists, leaving unchanged."
}

# --- Create Windows Service ---

Write-Host "==> Creating Windows service..."

$installedElectron = $electronCheck

# Create the service wrapper script
$serviceWrapper = Join-Path $installDir "panelctl-service-wrapper.cmd"
$wrapperContent2 = @"
@echo off
:: Panel Control Windows Service Wrapper
:: Starts the Electron app as if it were a service.
:: Uses start /wait to block and return exit code.

:: Try to detect if we're in a user session; if not, just launch the app.
set DISPLAY=
set WAYLAND_DISPLAY=

:: Launch Electron app
start /wait "" "$installedElectron" "$installDir"

exit %ERRORLEVEL%
"@
if (Test-Path $serviceWrapper) {
  Set-ItemProperty -Path $serviceWrapper -Name IsReadOnly -Value $false
}
[System.IO.File]::WriteAllText($serviceWrapper, $wrapperContent2)

# Create the Windows service using sc.exe
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = New-Object Security.Principal.WindowsPrincipal($identity)
$isAdministrator = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$serviceCreationFailed = $false

if (-not $isAdministrator) {
  Write-Host "    Administrator privileges are not available; skipping Windows service creation."
  $serviceCreationFailed = $true
}
else {
  & sc.exe create $serviceName `
    binPath= "`"$serviceWrapper`"" `
    start= auto `
    DisplayName= "Panel Control"

  if ($LASTEXITCODE -ne 0) {
    Write-Warning "  sc.exe service creation returned error $LASTEXITCODE"
    $serviceCreationFailed = $true
  }
}

if ($serviceCreationFailed) {
  Write-Host "  Attempting fallback: creating startup shortcut instead..."
  Write-Host "  To attempt Windows service installation, run this script as Administrator."

  # Fallback: create a startup shortcut
  $startupDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Startup"
  New-Item -ItemType Directory -Path $startupDir -Force | Out-Null
  $shortcutPath = Join-Path $startupDir "panel-control.lnk"

  # Use PowerShell to create the shortcut
  $shell = New-Object -ComObject WScript.Shell
  $lnk = $shell.CreateShortcut($shortcutPath)
  $lnk.TargetPath = "$installedElectron"
  $lnk.Arguments = "`"$installDir`""
  $lnk.WorkingDirectory = "$installDir"
  $lnk.Save()

  Write-Host "    Startup shortcut created at: $shortcutPath"
  Write-Host "  (Traditional service creation skipped due to errors)"

  # Service mode is shortcut
  $serviceMode = "shortcut"
}
else {
  $serviceMode = "service"
  & sc.exe description $serviceName "Panel Control desktop panel" | Out-Null
  # Enable service to start with Windows
  & sc.exe config $serviceName start= auto

  Write-Host "    Windows service '$serviceName' created successfully"
}

# --- Refresh service configuration ---

if ($serviceMode -eq "service") {
  Write-Host "==> Refreshing service configuration..."
  & sc.exe query $serviceName | Out-Null
}

# --- Start/Enable service (if not --no-start) ---

if ($noStart -eq $false) {
  if ($serviceMode -eq "service") {
    Write-Host "==> Enabling and starting $serviceName..."

    # Enable the service to start automatically
    & sc.exe config $serviceName start= auto

    # Start the service
    $startResult = & sc.exe start $serviceName

    if ($LASTEXITCODE -ne 0) {
      Write-Warning "  Service start returned error $LASTEXITCODE"
      Write-Host "  To start the app manually later, use: panelctl start"
    }
    else {
      Write-Host "    Service started successfully"
    }

    # Show status
    Write-Host "==> Status:"
    & sc.exe query $serviceName
  }
  else {
    Write-Host "==> Startup shortcut configured; app will launch on next login."
    Write-Host "    To start now: panelctl start"
  }
}
else {
  Write-Host "==> Skipping start (--no-start)."
  Write-Host "    To start later: panelctl start"
  if ($serviceMode -eq "service") {
    # Still ensure service is enabled for auto-start
    & sc.exe config $serviceName start= auto | Out-Null
  }
}

Write-Host ""
Write-Host "==> Done."
Write-Host "    Manage with:"
Write-Host "      panelctl start    - Start the app/service"
Write-Host "      panelctl stop     - Stop the app/service"
Write-Host "      panelctl restart  - Restart the app/service"
Write-Host "      panelctl status   - Check status"
Write-Host "      panelctl uninstall - Uninstall Panel Control"
Write-Host "    Open a new PowerShell window before running panelctl."
Write-Host ""
Write-Host "    App files: $installDir"
Write-Host "    Service:   $serviceName"
if ($serviceMode -eq "shortcut") {
  Write-Host "    Mode:      Startup shortcut (service creation deferred)"
}
else {
  Write-Host "    Mode:      Windows service"
}
Write-Host "    Electron:  $electronBin"
Write-Host "    Env file:  $envFile"