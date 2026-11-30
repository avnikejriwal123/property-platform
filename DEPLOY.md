# Deploying Aangan (Vercel + Supabase only)

The website AND its API both run on **Vercel** (the API is inside the Next.js app: `nestly-web/server/`, served at `/api/*`).
**Supabase** is the database, login, file storage and AI functions. There is no Render and no `API_URL`.

## Vercel
1. Import this GitHub repo.
2. **Settings -> General -> Root Directory = `nestly-web`**.
3. **Settings -> Environment Variables** (all environments):
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://aewewkznoxymighrhbrb.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_KEY` = the **publishable** key (Supabase dashboard -> Project Settings -> API Keys -> "Publishable key", starts with `sb_publishable_`)
4. Deploy (or Redeploy without build cache).

## Supabase
Authentication -> URL Configuration: add your Vercel address as the **Site URL** and as a **Redirect URL**.

## Notes
- No secret keys are needed on Vercel. Cloudflare AI keys live inside Supabase (Edge Function secrets).
- Vercel limits a request body to about 4.5 MB, so single photos or documents bigger than that can't be uploaded.
- Check it works: open `https://<your-site>/api/health` -> `{"server":"ok","supabase":"ok"...}`.
