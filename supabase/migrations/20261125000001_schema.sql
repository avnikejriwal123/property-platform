-- =====================================================================
-- BLOCK 1: SCHEMA (tables + indexes)
-- Safe to run more than once: "if not exists" skips anything already made.
-- =====================================================================
begin;

-- ---------- owners: people who list properties ----------
create table if not exists public.owners (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid unique references auth.users (id) on delete cascade,
  name                text not null check (char_length(name) between 1 and 120),
  email               text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone               text check (phone is null or phone ~ '^\+?[0-9 \-]{7,20}$'),
  about               text check (about is null or char_length(about) <= 2000),
  verification_status text not null default 'not_started'
                      check (verification_status in
                        ('not_started', 'pending', 'verified', 'demo_verified', 'failed')),
  created_at          timestamptz not null default now()
);
-- NOTE: there is deliberately NO column for Aadhaar / PAN / any ID number.
-- ID documents go into the private "owner-documents" storage bucket (Block 3).

-- ---------- visitors: people who browse and book tours ----------
create table if not exists public.visitors (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid unique references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 120),
  email      text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone      text check (phone is null or phone ~ '^\+?[0-9 \-]{7,20}$'),
  city       text,
  created_at timestamptz not null default now()
);

-- ---------- properties: the listings ----------
create table if not exists public.properties (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references public.owners (id) on delete cascade,
  title            text not null check (char_length(title) between 3 and 150),
  description      text check (description is null or char_length(description) <= 5000),
  property_type    text not null,   -- allowed values are set further down (residential only)
  listing_type     text not null check (listing_type in ('sale', 'rent')),
  price            numeric(14, 2) not null check (price >= 0),   -- INR. For rent = monthly rent
  bedrooms         smallint check (bedrooms is null or bedrooms between 0 and 50),
  bathrooms        smallint check (bathrooms is null or bathrooms between 0 and 50),
  area_sqft        numeric(10, 2) check (area_sqft is null or area_sqft > 0),
  city             text not null,
  locality         text,
  address          text,
  amenities        text[] not null default '{}',
  status           text not null default 'draft'
                   check (status in ('draft', 'published', 'sold', 'rented')),
  virtual_tour_url text check (virtual_tour_url is null or virtual_tour_url ~* '^https://'),
  cover_image_url  text check (cover_image_url is null or cover_image_url ~* '^https://'),
  created_at       timestamptz not null default now()
);

-- ---------- property_images: extra photos for a listing ----------
create table if not exists public.property_images (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  image_url   text not null check (image_url ~* '^https://'),
  caption     text check (caption is null or char_length(caption) <= 200),
  sort_order  integer not null default 0 check (sort_order >= 0),
  created_at  timestamptz not null default now(),
  unique (property_id, sort_order)          -- no two photos in the same position
);

-- ---------- tour_bookings: a visitor asks for a tour time ----------
create table if not exists public.tour_bookings (
  id             uuid primary key default gen_random_uuid(),
  property_id    uuid not null references public.properties (id) on delete cascade,
  visitor_id     uuid not null references public.visitors (id) on delete cascade,
  requested_time timestamptz not null,
  status         text not null default 'requested',  -- allowed values are set further down
  created_at     timestamptz not null default now()
);
-- In the app this table is called "Visits".

-- ---------- inquiries: a visitor sends a message about a listing ----------
create table if not exists public.inquiries (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  visitor_id  uuid not null references public.visitors (id) on delete cascade,
  message     text not null check (char_length(message) between 1 and 2000),
  created_at  timestamptz not null default now()
);

-- ---------- saved_properties: a visitor's "favourites" ----------
create table if not exists public.saved_properties (
  visitor_id  uuid not null references public.visitors (id) on delete cascade,
  property_id uuid not null references public.properties (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (visitor_id, property_id)    -- the same property can be saved only once
);

-- =====================================================================
-- V0 PRD ADDITIONS
-- "add column if not exists" means this also upgrades a database that
-- was made with the earlier version of this file.
-- =====================================================================

-- Extra listing details the PRD asks for (detail page, filters, compare)
alter table public.properties
  add column if not exists furnishing          text
      check (furnishing is null or furnishing in ('unfurnished', 'semi_furnished', 'fully_furnished')),
  add column if not exists floor_number        smallint check (floor_number is null or floor_number between -2 and 200),
  add column if not exists total_floors        smallint check (total_floors is null or total_floors between 0 and 200),
  add column if not exists parking_spots       smallint check (parking_spots is null or parking_spots between 0 and 20),
  add column if not exists property_age_years  smallint check (property_age_years is null or property_age_years between 0 and 200),
  add column if not exists available_from      date,           -- when the home can be moved into
  add column if not exists security_deposit    numeric(14, 2) check (security_deposit is null or security_deposit >= 0),
  add column if not exists maintenance_monthly numeric(12, 2) check (maintenance_monthly is null or maintenance_monthly >= 0),
  add column if not exists floor_plan_url      text check (floor_plan_url is null or floor_plan_url ~* '^https://'),
  add column if not exists video_url           text check (video_url is null or video_url ~* '^https://'),
  add column if not exists updated_at          timestamptz not null default now();

-- A visit can carry a short note from the seller (e.g. why it was declined)
alter table public.tour_bookings
  add column if not exists seller_note text check (seller_note is null or char_length(seller_note) <= 500);

-- V0 is residential only, so commercial listings are removed
-- (this deletes the old commercial demo rows from the earlier seed).
delete from public.properties where property_type = 'commercial';

alter table public.properties drop constraint if exists properties_property_type_check;
alter table public.properties add  constraint properties_property_type_check
  check (property_type in ('apartment', 'independent_house', 'villa', 'plot'));

alter table public.properties drop constraint if exists properties_floor_check;
alter table public.properties add  constraint properties_floor_check
  check (floor_number is null or total_floors is null or floor_number <= total_floors);

-- Visit statuses from the PRD: seller can accept, reschedule or decline
alter table public.tour_bookings drop constraint if exists tour_bookings_status_check;
alter table public.tour_bookings add  constraint tour_bookings_status_check
  check (status in ('requested', 'confirmed', 'rescheduled', 'declined', 'completed', 'cancelled'));

-- Stop double-booking: one active visit per property per time slot
create unique index if not exists tour_bookings_no_double_booking
  on public.tour_bookings (property_id, requested_time)
  where status in ('requested', 'confirmed', 'rescheduled');

-- ---------- indexes (make searches and security checks fast) ----------
-- Main search filter: published listings by city / type / sale-or-rent / price
create index if not exists properties_search_idx
  on public.properties (city, property_type, listing_type, price)
  where status = 'published';
create index if not exists properties_price_idx    on public.properties (price) where status = 'published';
create index if not exists properties_owner_idx    on public.properties (owner_id);
create index if not exists property_images_prop_idx on public.property_images (property_id, sort_order);
create index if not exists tour_bookings_prop_idx   on public.tour_bookings (property_id);
create index if not exists tour_bookings_visitor_idx on public.tour_bookings (visitor_id);
create index if not exists inquiries_prop_idx       on public.inquiries (property_id);
create index if not exists inquiries_visitor_idx    on public.inquiries (visitor_id);
create index if not exists saved_properties_prop_idx on public.saved_properties (property_id);
-- PRD filters: amenities ("has gym AND lift"), bedrooms, furnishing, newest first
create index if not exists properties_amenities_idx  on public.properties using gin (amenities);
create index if not exists properties_bedrooms_idx   on public.properties (bedrooms)   where status = 'published';
create index if not exists properties_furnishing_idx on public.properties (furnishing) where status = 'published';
create index if not exists properties_newest_idx     on public.properties (created_at desc) where status = 'published';

commit;
