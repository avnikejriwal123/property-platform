-- =====================================================================
-- STAGE 1 (v1.1) "EXPLORE": richer listings, 360° tour rooms, floor plans
-- Safe to run more than once. Adds things only; deletes NOTHING.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 1. New columns on properties
-- ---------------------------------------------------------------------
alter table public.properties
  add column if not exists category            text not null default 'flat'
      check (category in ('flat', 'studio', 'luxury')),
  add column if not exists sale_price          numeric(14, 2)
      check (sale_price is null or sale_price >= 0),      -- only for "rent AND sale" listings
  add column if not exists carpet_area_sqft    numeric(10, 2)
      check (carpet_area_sqft is null or carpet_area_sqft > 0),
  add column if not exists lat                 numeric(9, 6) check (lat is null or lat between -90 and 90),
  add column if not exists lng                 numeric(9, 6) check (lng is null or lng between -180 and 180),
  add column if not exists highlights          text[] not null default '{}',   -- selling points
  add column if not exists nearby              jsonb  not null default '[]'::jsonb,  -- schools, hospitals, metro...
  add column if not exists floor_plan          jsonb,                           -- rooms + sizes, drawn as a 2D plan
  add column if not exists floor_plan_description text
      check (floor_plan_description is null or char_length(floor_plan_description) <= 5000),
  add column if not exists verification_status text not null default 'not_submitted'
      check (verification_status in ('not_submitted', 'pending', 'under_review', 'verified', 'rejected')),
  add column if not exists view_count          integer not null default 0 check (view_count >= 0);

-- "Rent AND sale": the listing is a rental (price = monthly rent) that also has a sale_price
alter table public.properties drop constraint if exists properties_sale_price_check2;
alter table public.properties add  constraint properties_sale_price_check2
  check (sale_price is null or listing_type = 'rent');

create index if not exists properties_popular_idx on public.properties (view_count desc) where status = 'published';
create index if not exists properties_area_idx    on public.properties (area_sqft desc)  where status = 'published';
create index if not exists properties_category_idx on public.properties (category)       where status = 'published';

-- ---------------------------------------------------------------------
-- 2. Page views: a function that adds 1 to a published listing's view_count
--    (visitors cannot edit view_count directly; only this function can)
-- ---------------------------------------------------------------------
create or replace function public.record_view(p_property_id uuid)
returns void
language sql security definer
set search_path = ''
as $$
  update public.properties set view_count = view_count + 1
  where id = p_property_id and status = 'published';
$$;
revoke all on function public.record_view(uuid) from public;
grant execute on function public.record_view(uuid) to anon, authenticated;

-- Don't let a page view change "updated_at" (it should only change when the seller edits)
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (to_jsonb(new) - 'view_count' - 'updated_at') = (to_jsonb(old) - 'view_count' - 'updated_at') then
    return new;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Sellers may write the new descriptive columns (NOT verification_status, NOT view_count)
-- ---------------------------------------------------------------------
grant insert (category, sale_price, carpet_area_sqft, lat, lng, highlights, nearby, floor_plan, floor_plan_description)
  on public.properties to authenticated;
grant update (category, sale_price, carpet_area_sqft, lat, lng, highlights, nearby, floor_plan, floor_plan_description)
  on public.properties to authenticated;

-- ---------------------------------------------------------------------
-- 4. property_panoramas: one 360° image per room of a listing
--    hotspots example: [{"yaw": 90, "pitch": -3, "to": 2, "label": "Bedroom"}]
--    where "to" is the sort_order of the room the arrow leads to.
-- ---------------------------------------------------------------------
create table if not exists public.property_panoramas (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  room_name   text not null check (char_length(room_name) between 1 and 60),
  room_type   text not null default 'other'
              check (room_type in ('living', 'bedroom', 'kitchen', 'bathroom', 'balcony', 'dining', 'other')),
  image_url   text not null check (image_url ~* '^(https://|panos/)'),
  sort_order  integer not null default 1 check (sort_order >= 0),
  initial_yaw numeric(6, 2) not null default 0,
  hotspots    jsonb not null default '[]'::jsonb,
  is_demo     boolean not null default false,       -- true = demonstration image, set only by the seed
  created_at  timestamptz not null default now(),
  unique (property_id, sort_order)
);
create index if not exists property_panoramas_prop_idx on public.property_panoramas (property_id, sort_order);

alter table public.property_panoramas enable row level security;

revoke all on table public.property_panoramas from anon, authenticated;
grant select on public.property_panoramas to anon, authenticated;
grant insert (property_id, room_name, room_type, image_url, sort_order, initial_yaw, hotspots)
  on public.property_panoramas to authenticated;
grant update (room_name, room_type, image_url, sort_order, initial_yaw, hotspots)
  on public.property_panoramas to authenticated;
grant delete on public.property_panoramas to authenticated;

drop policy if exists "panoramas: anyone reads panoramas of published listings" on public.property_panoramas;
drop policy if exists "panoramas: owner reads own"   on public.property_panoramas;
drop policy if exists "panoramas: owner adds"        on public.property_panoramas;
drop policy if exists "panoramas: owner edits own"   on public.property_panoramas;
drop policy if exists "panoramas: owner deletes own" on public.property_panoramas;

create policy "panoramas: anyone reads panoramas of published listings" on public.property_panoramas
  for select to anon, authenticated
  using (exists (select 1 from public.properties p where p.id = property_id and p.status = 'published'));
create policy "panoramas: owner reads own" on public.property_panoramas
  for select to authenticated
  using (private.owner_owns_property(property_id));
create policy "panoramas: owner adds" on public.property_panoramas
  for insert to authenticated
  with check (private.owner_owns_property(property_id));
create policy "panoramas: owner edits own" on public.property_panoramas
  for update to authenticated
  using (private.owner_owns_property(property_id))
  with check (private.owner_owns_property(property_id));
create policy "panoramas: owner deletes own" on public.property_panoramas
  for delete to authenticated
  using (private.owner_owns_property(property_id));

-- ---------------------------------------------------------------------
-- 5. Public view: published listings + owner's NAME only (now with the new columns)
-- ---------------------------------------------------------------------
drop view if exists public.properties_feed;
create view public.properties_feed
with (security_invoker = false)
as
select
  p.id, p.title, p.description, p.property_type, p.category, p.listing_type, p.price, p.sale_price,
  p.bedrooms, p.bathrooms, p.area_sqft, p.carpet_area_sqft, p.city, p.locality, p.address, p.lat, p.lng,
  p.amenities, p.highlights, p.nearby, p.cover_image_url, p.floor_plan_url, p.floor_plan,
  p.floor_plan_description, p.video_url,
  p.furnishing, p.floor_number, p.total_floors, p.parking_spots,
  p.property_age_years, p.available_from, p.security_deposit, p.maintenance_monthly,
  p.verification_status, p.view_count,
  p.created_at, p.updated_at,
  p.owner_id,
  o.name as owner_name
from public.properties p
join public.owners o on o.id = p.owner_id
where p.status = 'published';

revoke all on public.properties_feed from anon, authenticated;
grant select on public.properties_feed to anon, authenticated;

commit;
