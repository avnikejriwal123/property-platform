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

## API (now INSIDE Next.js; Render is not used)
- The API lives in `nestly-web/server/` (Express-style route files + `express-lite.js`/`multer-lite.js`) and is served by `nestly-web/app/api/[[...path]]/route.js` on Vercel. No `API_URL`. `api-server/` below is the OLD standalone version, kept only for the plain-HTML `byop-app`.

## Node.js server (old; added by user decision; overrides the old "no other backend" rule)
- `api-server/` is a Node.js + Express server: it serves `byop-app/` and ALL data goes through its `/api/*` routes
  (`routes/listings.js` public, `routes/me.js` logged-in user, `routes/seller.js` seller + uploads).
- The browser uses supabase-js ONLY for login/logout/session. Every data read/write is a `fetch` to `/api/...` via `api()` in `byop-app/js/data.js`.
- The server calls Supabase with the publishable key + the caller's login token (`Authorization: Bearer ...`), so RLS still applies. No secret key, ever.
- `/api/meta` reports which DB features exist (`stage1`, `panoramas`, `visits`); the front end hides controls whose columns/tables aren't in the live DB yet. Any new column/table feature must be detected the same way until its migration is pushed.
- When adding a DB feature: migration first, then the API route, then the front end — keep all three in sync.
- Supabase stays the database, auth and file storage.
- Secrets (e.g. ANTHROPIC_API_KEY) live ONLY in environment variables on the server, never in code, git or the browser. `.env` stays git-ignored.
- Run locally: `cd api-server && npm install && npm start` then open http://localhost:3000

## AI search (Part 2)
- Supabase Edge Function `ai-search` (`supabase/functions/ai-search/`, deployed with `--no-verify-jwt --use-api`) calls Cloudflare Workers AI; secrets `CF_ACCOUNT_ID`/`CF_API_TOKEN` live ONLY in Supabase secrets. The browser never calls it: it calls `POST /api/ai-search` (Node), which forwards with the publishable key. On any failure the browser falls back to `lib/searchParser.js`.
- `POST /api/search-events` writes to the insert-only `search_events` table (analytics; read it in the Supabase dashboard).
- NEVER run `supabase secrets list` (it prints the secret values).

## AI visualizer (Part 3)
- Edge Function `visualize-room` (deployed `--no-verify-jwt --use-api`; it checks the user's token itself, 10 new renders/user/day). The browser calls `POST /api/visualize` (Node forwards the user's token).
- User decision (overrides "never service_role"): ONLY inside this function, Supabase's built-in `SUPABASE_SERVICE_ROLE_KEY` is used to save renders (`style_renders` table + `style-renders` bucket). It is never in the app code, git or the browser. `service_role` has select+insert on `style_renders` only.
- Small (480px) source photos live in `style-renders/_src/<property_id>/<room>.jpg` (made by `tools/visualizer-prep.mjs`); the model only accepts inputs under 512x512. Pre-made demo renders: `tools/visualizer-pregen.mjs` (needs the temporary `PREGEN_KEY` secret; unset it when done).

## Design (Courtyard clay)
- ALL colours, fonts, spacing, radius and motion live in `nestly-web/app/theme.css` (change the 5 `--c-*` palette lines to re-theme). `node tools/contrast-check.mjs` verifies WCAG AA for the colour pairs.
- Intro: `components/Intro.js` (+ the tiny script in `app/layout.js` `<head>` that picks full/short/none). `?intro=1` forces the full intro. Step-in arch transition: `lib/stepIn.js`.

## Seller verification (Part 4, DEMO)
- Wizard in `nestly-web/components/ListingForm.js`; documents go to the PRIVATE `owner-documents` bucket (`<user id>/<request id>/<file>`). Checks run in the browser (`lib/verifyDocs.js`, pdf.js); only pass/fail/manual results are stored, never text or ID numbers.
- Only `private.finish_verification` (via `public.submit_verification_result`) can set a request verified / `owners.verification_status = 'demo_verified'`. Always label it "Demo verification, not a legal check".
- Edge Function `write-description` (20/day/user, counted in `ai_usage`); the browser calls `/api/seller/write-description`.

## Sound
- Real CC0 recordings ONLY (no synthesised sounds). See `docs/SOUNDS.md`; test page `/sounds.html`. Only the intro sounds + 3 UI sounds (tok+whoosh, chime, bell) exist; everything else is silent.

## Versioning
- After each working version, commit to git and tag it (v0, v1, v2, ...).

## App
- The product is now called **Aangan** (tagline: "Step in before you move in."). Folder/package names (`nestly-web`) and internal ids (localStorage `nestly_compare`, service-worker cache prefix `nestly-next-`) keep the old name on purpose.
- Home page = hero + search bar + ALL published homes (Filters panel, chips, Sort). `lib/searchParser.js` (`parseSearch`) is the single place that turns typed text into filters (Part 2 replaces it with AI/voice). "Recommended" sort = `featured_rank` first, then newest.
- `nestly-web/` = the Next.js (16.x, App Router, plain JS) version of the site (user decision). It calls the Node API through a
  `/api/*` rewrite (API_URL, default http://localhost:3000) and reads the Supabase URL + publishable key from `byop-app/js/config.js`.
  Run: API in `api-server` (port 3000) + `npm run dev` in `nestly-web` (port 3001). Read `node_modules/next/dist/docs/` before using Next APIs.
- `byop-app/` = the original plain HTML/CSS/JS version (served by the Node server). Keep both working until the user retires one.
- The root `app/`, `index.html`, `script.js`, `style.css` belong to the separate Casa Luma site — don't mix Aangan into them.
- Written for a beginner: keep code simple and explain how to run and test it.
- Follow the PRD (WEB platform 2.pdf) and its PWA addendum. Table names: visitors, owners, properties (+ `properties_feed` view), saved_properties, inquiries, tour_bookings.
- Service worker must NEVER cache requests to `supabase.co` or to `/api/`.
