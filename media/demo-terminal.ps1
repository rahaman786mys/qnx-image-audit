$ErrorActionPreference = 'Continue'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo
$Host.UI.RawUI.WindowTitle = 'qnx-image-audit demo'

function Step($text) {
  Write-Host ""
  Write-Host "PS> $text" -ForegroundColor Green
  Start-Sleep -Milliseconds 900
}

Clear-Host
Write-Host "qnx-image-audit  -  pre-flash audit for QNX 8.0 images" -ForegroundColor Cyan
Write-Host "host tool, Node 20+, no runtime dependencies" -ForegroundColor DarkGray
Write-Host ""
Write-Host "A missing library or an unresolvable SLM graph fails at boot," -ForegroundColor Gray
Write-Host "not at build time. This checks the image tree first." -ForegroundColor Gray
Start-Sleep -Seconds 3

# ---- broken image ---------------------------------------------------------
Clear-Host
Write-Host "BROKEN IMAGE" -ForegroundColor Red
Step "node bin/qnx-analyze --image examples/broken-image"
node bin/qnx-analyze --image examples/broken-image
Write-Host ""
Write-Host "exit=$LASTEXITCODE  (7 errors + 2 info)" -ForegroundColor Yellow
Start-Sleep -Seconds 9

# ---- clean image ----------------------------------------------------------
Clear-Host
Write-Host "CLEAN IMAGE" -ForegroundColor Green
Step "node bin/qnx-analyze --image examples/clean-image"
node bin/qnx-analyze --image examples/clean-image
Write-Host ""
Write-Host "exit=$LASTEXITCODE  (no errors or warnings; info does not block)" -ForegroundColor Yellow
Start-Sleep -Seconds 9

# ---- JSON + CI ------------------------------------------------------------
Clear-Host
Write-Host "JSON + CI" -ForegroundColor Cyan
Step "node bin/qnx-analyze --image examples/broken-image --json report.json"
node bin/qnx-analyze --image examples/broken-image --json report.json
Write-Host "exit=$LASTEXITCODE" -ForegroundColor Yellow
Start-Sleep -Seconds 2

Step "node cli-report/render.mjs report.json --summary-only"
node cli-report/render.mjs report.json --summary-only
Write-Host ""
Write-Host "One command. One JSON contract. One exit code for CI." -ForegroundColor Cyan
Start-Sleep -Seconds 8
