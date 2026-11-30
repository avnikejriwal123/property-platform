# Aangan database (Supabase) in plain English

Supabase holds three things: the **database** (tables below), **file storage** (3 buckets) and **login**. The website never talks to the database directly:
the browser calls `/api/...` (Next.js on Vercel), and that code talks to Supabase using only the **public ("publishable") key plus the signed-in user's own login token**.
So the database's own rules ("Row Level Security", RLS) decide who can see and change what. There is no secret key in the website.

Every table has RLS **on**. A table with no rule for an action means nobody (from the website) can do that action.
Writes are also limited **column by column** (for example a seller can edit a listing's title but never its verification flag).

## Who is who
- **Guest**: not logged in (role `anon`).
- **Signed-in user** (role `authenticated`). Each user can have a **visitor** profile (buyer side) and/or an **owner** profile (seller side).
- **Server functions**: Supabase Edge Functions use Supabase's built-in server key, only inside Supabase. They are the only thing that can write `style_renders` and `ai_usage`.

## Tables

| Table | What it stores | Who can read | Who can write |
|---|---|---|---|
| `visitors` | Buyer profile: name, email, phone, city, linked to a login | The user themself; a seller can see visitors who contacted them (enquiry/visit) | The user creates and edits their own (name, email, phone, city) |
| `owners` | Seller profile: name, email, phone, about, **verification_status** | The user themself | The user creates their own and edits contact details. `verification_status` can NOT be edited by the app: only the verification function sets it (`demo_verified`) |
| `properties` | Every listing: title, price, type, beds/baths, address, amenities, description, status (draft/published/sold/rented), cover photo, floor plan, nearby places, `featured_rank`, `view_count`, `is_demo`, `verification_status` | Guests and users: **published** listings. Owners also their own drafts | Owners create/edit/delete their own listings (only the listed columns; never `owner_id` changes, `verification_status`, `view_count`, `featured_rank`, `is_demo`) |
| `property_images` | Photos of a listing (URL, order, caption/credit) | Guests: photos of published listings. Owners: their own | Owners add/edit/delete photos on their own listings |
| `tour_scenes` | The virtual tour: one row per room photo with the hotspots between rooms | Guests: scenes of published listings. Owners: their own | Owners on their own listings |
| `property_panoramas` | Older real-360 panorama rooms (kept for the original demo homes; the viewer still uses them if a listing has no tour scenes) | Same as scenes | Owners on their own listings |
| `saved_properties` | Favourites: which visitor saved which listing | The visitor themself | The visitor adds and removes their own |
| `inquiries` | Enquiry messages from a visitor about a listing | The visitor who wrote it and the seller of that listing | The visitor creates (as themself). Nobody edits or deletes |
| `tour_bookings` | Visit requests: who, which listing, requested time, type (in person/video), guests, note, status, seller note | The visitor and the seller of that listing | The visitor creates. The visitor or seller change status/time/note, within booking rules enforced by triggers |
| `visit_events` | The history of one visit (requested, confirmed, rescheduled ...) | The visitor and the seller | Nobody from the app: written automatically by a database trigger |
| `search_events` | Analytics: what people searched (text, the filters we understood, voice or typed, how many results). Contains the text people type, so treat it as private | **Nobody from the app.** You read it in the Supabase dashboard | Anyone (guest or signed in) can only **add** a row |
| `style_renders` | Every AI interior picture made by the visualizer (also the reuse cache) | Guests and users: renders of published listings | **Nobody from the app.** Only the `visualize-room` function |
| `verification_requests` | A seller's demo verification attempt: status, pass/fail check results, reason | The owner who made it | The owner can only create a request. Status and results are set ONLY by the verification function (see below) |
| `verification_documents` | Which two documents (ownership proof, ID proof) were uploaded for a request: file name, type, size, private storage path. **No document text and no ID numbers are ever stored** | The owner | The owner adds the two documents to their own open request |
| `ai_usage` | A counter: one row per AI description written, so each user is limited to 20 a day | **Nobody from the app** | Only the `write-description` function |

## View
- `properties_feed`: the public listing feed (published homes + the owner's **name** + `owner_verified` + `has_tour`). It is deliberately a "security definer" view: guests are not allowed to read the `owners` table, so the view reads it for them, but it only exposes safe columns and only published rows. (The Supabase advisor flags this as an ERROR; it is intended and documented on the view itself.)

## Functions (all have a fixed `search_path`)
| Function | What it does | Who can run it |
|---|---|---|
| `private.my_owner_id()`, `private.my_visitor_id()` | Return the signed-in user's own profile id (used inside RLS rules) | Signed-in users |
| `private.owner_owns_property(id)`, `private.visitor_contacted_me(id)` | Yes/no helpers for RLS rules | Signed-in users |
| `private.finish_verification(request, checks)` + `public.submit_verification_result(...)` | The **only** way a request becomes "Verified (demo)": needs both documents and all 5 checks passed; then sets `owners.verification_status = 'demo_verified'` | Signed-in owners, for their own request |
| `public.get_booked_slots(listing)` | Returns only the times already booked (never who) | Signed-in users |
| `public.record_view(listing)` | Adds 1 to a published listing's view count | Everyone (page views) |
| `private.log_visit_event`, `private.touch_booking`, `private.tour_booking_rules`, `private.set_updated_at` | Triggers: write visit history, enforce booking rules, keep `updated_at` current | Run automatically |
| `public.rls_auto_enable()` | Supabase helper that turns RLS on for new tables | Run automatically (not callable from the API) |

## Storage buckets
| Bucket | Public? | What | Rules |
|---|---|---|---|
| `property-images` | Public read | Listing photos (seller uploads, our showcase and demo photos) | Sellers can add/change/delete only inside their own folder `<user id>/...`. 5 MB, JPG/PNG/WEBP |
| `owner-documents` | **Private** | Verification documents at `<user id>/<request id>/<file>` | Only that user can read, add, change or delete inside their own folder. 10 MB, PDF/JPG/PNG |
| `style-renders` | Public read | AI room pictures, and small source copies under `_src/` | **No uploads from the app**; only the `visualize-room` function writes |

## Where each feature keeps its data
| Feature | Stored in |
|---|---|
| Listings, price, details, status | `properties` |
| Photos | `property_images` + bucket `property-images` |
| Virtual tour | `tour_scenes` (+ `property_panoramas` for old demo homes) |
| Floor plan, nearby places, highlights | columns on `properties` (`floor_plan`, `nearby`, `highlights`) |
| Favourites | `saved_properties` |
| Compare list | **Browser only** (`localStorage`), by design |
| Enquiries | `inquiries` |
| Visit booking and history | `tour_bookings` + `visit_events` |
| Buyer / seller profiles | `visitors` / `owners` |
| Search analytics | `search_events` |
| AI interior pictures | `style_renders` + bucket `style-renders` |
| Seller verification | `verification_requests`, `verification_documents`, bucket `owner-documents`, `owners.verification_status` |
| AI description limit | `ai_usage` |
| Page views | `properties.view_count` |
| Showcase order | `properties.featured_rank` |
| Sound on/off, "intro already seen", voice language | Browser only (preferences, no personal data) |
| Search filters | In the web address (URL), so searches can be shared |
| Login | Supabase Auth (`auth.users`) |

## Things Supabase cannot fix from SQL
- **Leaked-password protection** (Authentication -> Sign In / Providers -> Password): switch it on in the dashboard. It needs the Pro plan; on the free plan the advisor warning stays.
