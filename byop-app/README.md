# Nestly — V0 property marketplace (PWA)

Plain HTML + CSS + JavaScript + supabase-js. **No build step.** The backend is Supabase (see `../supabase/migrations`).

## Files
| File | What it does |
|---|---|
| `index.html` | The one page. Everything else is drawn into it by JavaScript. |
| `js/config.js` | **The only place** with the Supabase URL + publishable key and the app name. |
| `js/utils.js` | Price formatting (₹95 lakh), dates, messages, compare list. |
| `js/data.js` | Everything that talks to Supabase (search, profiles, favourites, visit slots). |
| `js/buyer.js` | Home, search, property detail, favourites, compare, enquiry, visits, login. |
| `js/seller.js` | Seller dashboard, create/edit listing, uploads, enquiries, visit management. |
| `js/app.js` | Page routing, login box, service-worker + update prompt + install button. |
| `sw.js`, `manifest.webmanifest`, `offline.html`, `icons/` | The PWA parts. |
| `js/vendor/supabase.js` | supabase-js v2.45.4, saved locally so the app shell works offline. |

## Run it on your computer
```bash
cd byop-app
python3 -m http.server 8080
```
Open <http://localhost:8080>. (`localhost` counts as secure, so the service worker works there.)

## Supabase settings (do once)
Supabase dashboard → **Authentication → URL Configuration**:
- **Site URL**: your deployed address (e.g. `https://nestly.netlify.app`)
- **Redirect URLs**: add that address **and** `http://localhost:8080`

For quick testing, you can turn off **Authentication → Providers → Email → "Confirm email"** so sign-up logs in straight away. Turn it back on for real use.

## Deploy (HTTPS is required for the PWA)
**Netlify:** drag the `byop-app` folder onto <https://app.netlify.com/drop>. You get an `https://….netlify.app` address. (`netlify.toml` already stops the host caching `sw.js`.)

## Releasing an update
Edit anything, then change `VERSION = "v1"` to `"v2"` in `sw.js` and redeploy. Open users see **"Update available — Refresh"**. It asks before refreshing if a form or booking is open.

## Test script (the PRD demo)
Use two accounts in two browser windows (or one normal + one private window): **Seller** and **Buyer**.

**Seller first** (so there is something new to find)
1. Sign up as the seller → click **Seller side** → **Switch to the seller side**.
2. **+ New listing**: fill title, For rent, Apartment, price `48000`, city `Bengaluru`, locality `Indiranagar`, bedrooms `2`, furnishing *Fully furnished*, a few amenities.
3. Add 2–3 photos (JPG/PNG/WEBP under 5 MB) and a floor-plan image → **Save draft & preview**.
4. You land on the preview (only you can see a draft). Click **Publish**. ✓ "Published" appears only after Supabase confirms.
5. Open the home page in the Buyer window: the new listing is there.
6. Try **Unpublish** and **Publish** again (Dashboard → Listings → Active/Inactive).

**Buyer**
1. Sign up as the buyer. Home → **Rent** → search `2BHK in Indiranagar`.
2. Filters: max price `50000`, Furnishing *Fully furnished* → cards appear.
3. Open a property: photos, price, details, amenities, floor plan. Empty fields say "Not provided".
4. ♡ **Favourite** it, tick **Compare** on a second property, open **Compare**.
5. **Enquire** → type a message → **Send enquiry**. The "Sent ✓" message appears only on success.
6. **Schedule visit** → pick a date and a slot → **Request visit** → see **My visits** (status *requested*).

**Seller again**
1. Dashboard → **Enquiries**: message + buyer name/phone for the right listing. (Buyers can add a phone under their name → *Account*.)
2. **Visit requests** → **Accept** or **Reschedule** (pick a new slot) or **Decline**.
3. Buyer's **My visits** shows the new status; after a reschedule the buyer can **Accept new time** or **Cancel**.

**Rules to try**
- Book the same slot from a second buyer account → "That time was just booked. Please pick another." Taken slots are greyed out.
- Slots are 30 minutes, 9:00 AM–7:30 PM India time, in the future only.

## PWA tests
1. **Installable:** Chrome/Edge desktop → install icon in the address bar (or the footer *Install app* button). Android Chrome → menu → *Install app*. iPhone: Safari → Share → *Add to Home Screen*.
2. **Offline:** DevTools → Application → Service Workers → tick **Offline**, reload → the app opens and shows a yellow "You are offline" bar. Try sending an enquiry → clear error + **Retry**, never "Sent".
3. **Update:** change `VERSION` in `sw.js`, redeploy, reload twice → "Update available — Refresh".
4. **Supabase never cached:** DevTools → Application → Cache Storage → `nestly-shell-v1` should contain only your own files, nothing from `supabase.co`.

## Not in V0 (on purpose)
Virtual tours, interactive floor plans, owner verification, commercial property, AI features, admin pages (use the Supabase dashboard).
