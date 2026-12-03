# Deploying TD Supply for free

The app runs as **one container** (`Dockerfile`): Next.js serves the site on `$PORT` and proxies `/api/*` and `/public/*` to NestJS on `localhost:3001`. One URL is all you need to share.

## Option A: instant link from your PC (Cloudflare Quick Tunnel)

You need Docker Desktop and `cloudflared` (`winget install --id Cloudflare.cloudflared`).

```powershell
npm run share
```

This builds and starts Postgres and the app (`docker-compose.yml`), waits until `http://localhost:8080` responds, then prints a `https://<random>.trycloudflare.com` link. Anyone with the link can use the site while your PC and the script are running.

- Stop sharing: press `Ctrl+C`. Stop the containers: `docker compose down` (data is kept in Docker volumes; add `-v` to wipe it).
- You get a new random URL on every run. No account or card is needed.
- Admin login: `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env` (defaults: `admin@local.test` / `Admin123!`). **Change them** before sharing: copy `.env.example` to `.env`.

## Option B: always-on link (Render + Neon, $0, no card)

1. **Database:** sign up at https://neon.tech, create a project, and copy the connection string (`postgresql://...?sslmode=require`).
2. **App:** push this repo to GitHub, then go to https://dashboard.render.com → **New → Blueprint** and pick the repo. Render reads `render.yaml`.
3. Fill in the prompted env vars: `DATABASE_URL` (from Neon), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optionally `TURNSTILE_SECRET` and the `MAIL_*` values. Both JWT secrets are generated for you.
4. After the deploy finishes, your public link is `https://tdsupply.onrender.com` (or whatever name Render assigned). CORS automatically allows Render's URL (`RENDER_EXTERNAL_URL`).

Free-tier limitations:
- The service sleeps after about 15 minutes idle; the first visit after that takes about 30–60 seconds.
- **Uploaded product images and videos are stored on the container disk and are lost on each redeploy or restart.** For permanent media, move uploads to a free object store (for example Cloudinary or Cloudflare R2).

## Environment reference

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | backend | Full Postgres URL (overrides the `DB_*` vars) |
| `DB_SYNC` | backend | `true` lets TypeORM create/update tables (there are no migrations) |
| `DB_SSL` | backend | Force TLS on or off (default: on for non-local hosts) |
| `FRONTEND_URL` | backend | Allowed CORS origins, comma-separated |
| `ALLOW_TUNNEL` | backend | `true` allows `*.trycloudflare.com` origins |
| `ENABLE_SWAGGER` | backend | Expose `/api/docs` in production |
| `TURNSTILE_SECRET` / `NEXT_PUBLIC_TURNSTILE_SITEKEY` | backend / frontend (build time) | Captcha; empty secret means the check is skipped |
| `BACKEND_INTERNAL_URL` | frontend | Where Next reaches Nest (default `http://localhost:3001`) |
