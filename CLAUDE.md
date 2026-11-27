# Project rules (permanent)

## Backend = Supabase (project ref: aewewkznoxymighrhbrb)
- All database changes go in NEW migration files in `supabase/migrations/`.
  Create them with `supabase migration new <name>` (run via `npx supabase ...` if the CLI is not installed globally), then apply with `supabase db push`.
- NEVER edit a migration that has already been pushed. Make a new one instead.
- Every new table must have Row Level Security turned on, with policies and
  column-level grants in the same style as `supabase/migrations/20261125000003_security.sql`.
- Before pushing, show the user the migration in plain words and WAIT for their OK.
  Warn clearly if it deletes tables, columns or data.
- NEVER use or store the `service_role` or secret key in the app. Only the publishable key (in one config file) is allowed in front-end code.
- Never ask the user to paste their database password in chat, and never save it in a file in this project.
  If a command needs browser login or the DB password (`supabase login`, `supabase link`), give the user the exact command to type in their own Terminal.

## Node.js server (added by user decision; overrides the old "no other backend" rule)
- `api-server/` is a Node.js + Express server: it serves `byop-app/` and ALL data goes through its `/api/*` routes
  (`routes/listings.js` public, `routes/me.js` logged-in user, `routes/seller.js` seller + uploads).
- The browser uses supabase-js ONLY for login/logout/session. Every data read/write is a `fetch` to `/api/...` via `api()` in `byop-app/js/data.js`.
- The server calls Supabase with the publishable key + the caller's login token (`Authorization: Bearer ...`), so RLS still applies. No secret key, ever.
- `/api/meta` reports which DB features exist (`stage1`, `panoramas`); the front end hides controls whose columns/tables aren't in the live DB yet. Any new column/table feature must be detected the same way until its migration is pushed.
- When adding a DB feature: migration first, then the API route, then the front end — keep all three in sync.
- Supabase stays the database, auth and file storage.
- Secrets (e.g. ANTHROPIC_API_KEY) live ONLY in environment variables on the server, never in code, git or the browser. `.env` stays git-ignored.
- Run locally: `cd api-server && npm install && npm start` then open http://localhost:3000

## Versioning
- After each working version, commit to git and tag it (v0, v1, v2, ...).

## App
- Plain HTML, CSS and JavaScript with supabase-js (no build step), written for a beginner: keep code simple and explain how to run and test it.
- Follow the PRD (WEB platform 2.pdf) and its PWA addendum. Table names: visitors, owners, properties (+ `properties_feed` view), saved_properties, inquiries, tour_bookings.
- Service worker must NEVER cache requests to `supabase.co` or to `/api/`.
