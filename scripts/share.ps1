# One command: build + start the full stack in Docker, then expose it via a free Cloudflare Quick Tunnel.
# Usage:  npm run share     (or)   powershell -ExecutionPolicy Bypass -File scripts/share.ps1
$ErrorActionPreference = 'Stop'
$port = if ($env:APP_PORT) { $env:APP_PORT } else { '8080' }

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw 'Docker Desktop is required: https://www.docker.com/products/docker-desktop/' }
if (-not (Get-Command cloudflared -ErrorAction SilentlyContinue)) { throw 'cloudflared is required:  winget install --id Cloudflare.cloudflared' }

Write-Host '>> Building and starting containers (first run takes a few minutes)...' -ForegroundColor Cyan
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { throw 'docker compose failed' }

Write-Host ">> Waiting for http://localhost:$port ..." -ForegroundColor Cyan
$ok = $false
for ($i = 0; $i -lt 90; $i++) {
  try { Invoke-WebRequest "http://localhost:$port" -UseBasicParsing -TimeoutSec 3 | Out-Null; $ok = $true; break } catch { Start-Sleep -Seconds 2 }
}
if (-not $ok) { docker compose logs --tail 50 app; throw 'App did not become ready' }

Write-Host '>> Opening public tunnel. Share the https://*.trycloudflare.com URL printed below.' -ForegroundColor Green
Write-Host '   Press Ctrl+C to stop sharing (containers keep running; stop them with: docker compose down)' -ForegroundColor DarkGray
cloudflared tunnel --no-autoupdate --url "http://localhost:$port"
