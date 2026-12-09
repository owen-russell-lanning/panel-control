$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot
$env:PANEL_DEV = "1"

npm run build
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

$electronPath = Join-Path $projectRoot "node_modules\electron\dist\electron.exe"
$electron = Start-Process -FilePath $electronPath -ArgumentList "." -WorkingDirectory $projectRoot -NoNewWindow -PassThru

try {
  while (-not $electron.HasExited) {
    $electron.WaitForExit(250) | Out-Null
  }
}
finally {
  if (-not $electron.HasExited) {
    $electron.CloseMainWindow() | Out-Null
    if (-not $electron.WaitForExit(10000)) {
      taskkill.exe /PID $electron.Id /T /F | Out-Null
      $electron.WaitForExit() | Out-Null
    }
  }
}

exit $electron.ExitCode
