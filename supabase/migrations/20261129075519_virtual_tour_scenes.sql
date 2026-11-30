-- =====================================================================
-- VIRTUAL TOUR: tour_scenes table, "has_tour" and "is_demo" on listings
-- Adds things only; deletes NOTHING. Safe to run more than once.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 1. tour_scenes: one wide photo (or full 360 image) per room of a listing
--    hotspots example: [{"target_scene_id": "<uuid>", "yaw": 90, "pitch": -3, "label": "Kitchen"}]
-- ---------------------------------------------------------------------
create table if not exists public.tour_scenes (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  room_name   text not null check (char_length(room_name) between 1 and 60),
  image_url   text not null check (image_url ~* '^https://'),
  is_full_360 boolean not null default false,      -- true = a real 360 degree (2:1) image
  sort_order  integer not null default 1 check (sort_order >= 0),
  initial_yaw numeric(6, 2) not null default 0,
  hotspots    jsonb not null default '[]'::jsonb check (jsonb_typeof(hotspots) = 'array'),
  created_at  timestamptz not null default now()
);
create index if not exists tour_scenes_prop_idx on public.tour_scenes (property_id, sort_order);

alter table public.tour_scenes enable row level security;

revoke all on table public.tour_scenes from anon, authenticated;
grant select on public.tour_scenes to anon, authenticated;
grant insert (property_id, room_name, image_url, is_full_360, sort_order, initial_yaw, hotspots)
  on public.tour_scenes to authenticated;
grant update (room_name, image_url, is_full_360, sort_order, initial_yaw, hotspots)
  on public.tour_scenes to authenticated;
grant delete on public.tour_scenes to authenticated;

drop policy if exists "scenes: anyone reads scenes of published listings" on public.tour_scenes;
drop policy if exists "scenes: owner reads own"   on public.tour_scenes;
drop policy if exists "scenes: owner adds"        on public.tour_scenes;
drop policy if exists "scenes: owner edits own"   on public.tour_scenes;
drop policy if exists "scenes: owner deletes own" on public.tour_scenes;

create policy "scenes: anyone reads scenes of published listings" on public.tour_scenes
  for select to anon, authenticated
  using (exists (select 1 from public.properties p where p.id = property_id and p.status = 'published'));
create policy "scenes: owner reads own" on public.tour_scenes
  for select to authenticated
  using (private.owner_owns_property(property_id));
create policy "scenes: owner adds" on public.tour_scenes
  for insert to authenticated
  with check (private.owner_owns_property(property_id));
create policy "scenes: owner edits own" on public.tour_scenes
  for update to authenticated
  using (private.owner_owns_property(property_id))
  with check (private.owner_owns_property(property_id));
create policy "scenes: owner deletes own" on public.tour_scenes
  for delete to authenticated
  using (private.owner_owns_property(property_id));

-- ---------------------------------------------------------------------
-- 2. properties.is_demo: true for the sample listings (their owners are made-up and have no login).
--    Nobody can set it from the app (it is not in any grant).
-- ---------------------------------------------------------------------
alter table public.properties add column if not exists is_demo boolean not null default false;
update public.properties set is_demo = true
where owner_id in (select id from public.owners where user_id is null);

-- ---------------------------------------------------------------------
-- 3. Public view: same as before + has_tour + is_demo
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
  o.name as owner_name,
  exists (select 1 from public.tour_scenes s where s.property_id = p.id) as has_tour,
  p.is_demo
from public.properties p
join public.owners o on o.id = p.owner_id
where p.status = 'published';

revoke all on public.properties_feed from anon, authenticated;
grant select on public.properties_feed to anon, authenticated;

commit;
