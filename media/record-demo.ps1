$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$out = Join-Path $PSScriptRoot 'qnx-image-audit-demo.mp4'

# Open a dedicated terminal window at a fixed screen position.
$wt = Get-Command wt.exe -ErrorAction SilentlyContinue
if ($wt) {
  Start-Process $wt.Source -ArgumentList @(
    '--pos', '100,100', '--size', '110,40',
    'powershell.exe', '-NoExit', '-NoProfile', '-ExecutionPolicy', 'Bypass',
    '-File', (Join-Path $PSScriptRoot 'demo-terminal.ps1')
  )
} else {
  Start-Process powershell.exe -ArgumentList @(
    '-NoExit', '-NoProfile', '-ExecutionPolicy', 'Bypass',
    '-File', (Join-Path $PSScriptRoot 'demo-terminal.ps1')
  )
}
Start-Sleep -Seconds 3

# Capture only the demo window region (position/size chosen above).
$ffmpeg = 'ffmpeg'
& $ffmpeg -y -f gdigrab -framerate 30 -offset_x 100 -offset_y 100 `
  -video_size 1000x760 -i desktop -t 55 -pix_fmt yuv420p $out
Write-Host "wrote $out"

Get-Process | Where-Object { $_.MainWindowTitle -like '*qnx-image-audit demo*' } |
  ForEach-Object { $_.CloseMainWindow() | Out-Null }
