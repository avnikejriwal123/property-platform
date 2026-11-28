# Deploying Nestly

Three pieces: **Supabase** (already live) + **Node API** (Render) + **Next.js site** (Vercel).

## 1. API on Render (free plan is fine)
1. render.com → New → Blueprint → pick this GitHub repo. It reads `render.yaml`.
2. After it deploys, open `https://<your-service>.onrender.com/api/health` — you should see `{"ok":true...}`.
3. (Later, for AI) Environment → add `ANTHROPIC_API_KEY`.

## 2. Website on Vercel
1. Project → Settings → General → **Root Directory = `nestly-web`**.
2. Settings → Environment Variables → add `API_URL` = `https://<your-service>.onrender.com` (no trailing slash).
3. Redeploy. (The Supabase URL + publishable key are read from `byop-app/js/config.js`, so nothing else is needed.)

## 3. Supabase
Settings → Authentication → URL Configuration: add your Vercel address as the Site URL / a Redirect URL.
