#!/usr/bin/env sh
# One command: build + start the full stack in Docker, then expose it via a free Cloudflare Quick Tunnel.
set -e
PORT="${APP_PORT:-8080}"
command -v docker >/dev/null || { echo "Docker is required"; exit 1; }
command -v cloudflared >/dev/null || { echo "cloudflared is required (brew install cloudflared / see Cloudflare docs)"; exit 1; }

echo ">> Building and starting containers..."
docker compose up -d --build

echo ">> Waiting for http://localhost:$PORT ..."
i=0
until curl -fs "http://localhost:$PORT" >/dev/null 2>&1; do
  i=$((i+1)); [ "$i" -gt 90 ] && { docker compose logs --tail 50 app; exit 1; }
  sleep 2
done

echo ">> Share the https://*.trycloudflare.com URL printed below (Ctrl+C to stop)."
exec cloudflared tunnel --no-autoupdate --url "http://localhost:$PORT"
