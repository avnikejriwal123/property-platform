# Aangan API server (Node.js + Express)

This server does two jobs:
1. It serves the website (the files in `../byop-app`).
2. It answers every data request the website makes at `/api/...`. It then talks to Supabase for the website.

Supabase is still the database, the login system and the photo storage.

## Run it
```bash
cd api-server
npm install      # first time only
npm start        # then open http://localhost:3000
```
`npm run dev` restarts the server automatically whenever you save a file.

## Is it connected?
Open http://localhost:3000/api/health. You should see `"supabase":"ok"`.
Open http://localhost:3000/api/meta to see which database features exist right now.

## Security
- The server uses only the **publishable** key, read from `byop-app/js/config.js`. It refuses to start if given a secret key.
- When you're logged in, the website sends your login token with each request. The server passes that token on to Supabase, so the database's own security rules (RLS) still decide what you can see or change.
- Secrets, such as a future AI key, go in environment variables. Never put them in code or git.

## API list
| Method | Path | Who | What |
|---|---|---|---|
| GET | /api/properties?type=&q=&bedrooms=&sort=... | anyone | search |
| GET | /api/properties/by-ids?ids=a,b | anyone | favourites / compare |
| GET | /api/properties/:id | anyone (sellers also get their own drafts) | one listing |
| GET | /api/properties/:id/images, /panoramas | anyone | photos, 360° rooms |
| GET | /api/properties/:id/booked-slots | logged in | taken visit times |
| POST | /api/properties/:id/view | anyone | +1 view |
| GET/PATCH | /api/me | logged in | profile (name, phone) |
| POST | /api/me/visitor, /api/me/owner | logged in | create a buyer / seller profile |
| GET/POST/DELETE | /api/saved[/:propertyId] | logged in | favourites |
| POST | /api/inquiries | logged in | send an enquiry |
| POST | /api/bookings, GET /api/bookings/mine, PATCH /api/bookings/:id | logged in | visits |
| GET/POST/PATCH/DELETE | /api/seller/properties[/:id] | seller | own listings |
| POST | /api/seller/properties/:id/status | seller | publish / unpublish / sold / rented |
| POST | /api/seller/properties/:id/images (form field `photos`) | seller | upload photos (JPG/PNG/WEBP, 5 MB max) |
| DELETE | /api/seller/images/:imageId | seller | remove a photo |
| POST/DELETE | /api/seller/properties/:id/floor-plan | seller | floor plan image |
| GET | /api/seller/inquiries, /api/seller/bookings | seller | enquiries and visits on your listings |
