# Nestly — Next.js website

This is the Next.js (React) version of the Nestly website.
- All data comes from the **Node.js API** in `../api-server`, and that server talks to Supabase.
- Login uses Supabase Auth in the browser, with the publishable key only.
- The Supabase URL and key are read from `../byop-app/js/config.js`, so there is still just one config file.

## Run it on your computer (two Terminal windows)
Window 1, the API:
```bash
cd "/Users/avnikejriwal/Mesa byop hackathon /api-server" && npm install && npm start
```
Window 2, the website:
```bash
cd "/Users/avnikejriwal/Mesa byop hackathon /nestly-web" && npm install && npm run dev
```
Then open **http://localhost:3001**. Next.js passes every `/api/...` request on to the API at http://localhost:3000.

## Pages
| URL | What it is |
|---|---|
| `/` | Home: featured homes, property types, top picks, how tours work |
| `/search?type=rent&q=2BHK` | Search with filters and sorting |
| `/property/<id>` | Property page: photos, 360° tour, overview, features, map, floor plan, enquire, book a visit |
| `/favourites`, `/compare`, `/visits`, `/account` | Buyer pages (favourites, visits and account need a login) |
| `/login` | Log in or sign up |
| `/seller`, `/seller/new`, `/seller/edit/<id>`, `/seller/preview/<id>` | Seller dashboard, listing form with photo uploads, preview |

## Build for production
```bash
npm run build && npm start
```
The service worker (offline support and the "Update available" bar) only runs in the production build.
When you deploy, set `API_URL` to the address of your deployed API server.
