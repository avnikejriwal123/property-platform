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

## Versioning
- After each working version, commit to git and tag it (v0, v1, v2, ...).

## App
- Plain HTML, CSS and JavaScript with supabase-js (no build step), written for a beginner: keep code simple and explain how to run and test it.
- Follow the PRD (WEB platform 2.pdf) and its PWA addendum. Table names: visitors, owners, properties (+ `properties_feed` view), saved_properties, inquiries, tour_bookings.
- Service worker must NEVER cache requests to `supabase.co`.
