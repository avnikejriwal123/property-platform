-- =====================================================================
-- BLOCK 3: SECURITY (Row Level Security, permissions, view, storage)
-- Safe to run more than once: old policies are dropped and re-created,
-- functions use "create or replace", buckets use "on conflict".
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 3.1  Turn on RLS for every table (no policy = nobody can see anything)
-- ---------------------------------------------------------------------
alter table public.owners           enable row level security;
alter table public.visitors         enable row level security;
alter table public.properties       enable row level security;
alter table public.property_images  enable row level security;
alter table public.tour_bookings    enable row level security;
alter table public.inquiries        enable row level security;
alter table public.saved_properties enable row level security;

-- ---------------------------------------------------------------------
-- 3.2  Private schema + helper functions
-- The "private" schema is NOT exposed by Supabase's API, so nobody can
-- call these functions from the website directly. Policies still can.
-- ---------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Which owners.id belongs to the logged-in user? (null if they are not an owner)
create or replace function private.my_owner_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select o.id from public.owners o where o.user_id = (select auth.uid());
$$;

-- Which visitors.id belongs to the logged-in user? (null if they are not a visitor)
create or replace function private.my_visitor_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select v.id from public.visitors v where v.user_id = (select auth.uid());
$$;

-- Does the logged-in user own this property?
create or replace function private.owner_owns_property(p_property_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.properties p
    join public.owners o on o.id = p.owner_id
    where p.id = p_property_id
      and o.user_id = (select auth.uid())
  );
$$;

-- Has this visitor sent an enquiry or visit request for one of MY listings?
-- (lets a seller see the contact details of people who contacted them)
create or replace function private.visitor_contacted_me(p_visitor_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.properties p
    join public.owners o on o.id = p.owner_id
    where o.user_id = (select auth.uid())
      and (exists (select 1 from public.inquiries i
                   where i.property_id = p.id and i.visitor_id = p_visitor_id)
        or exists (select 1 from public.tour_bookings b
                   where b.property_id = p.id and b.visitor_id = p_visitor_id))
  );
$$;

revoke all on function private.my_owner_id()               from public, anon;
revoke all on function private.my_visitor_id()             from public, anon;
revoke all on function private.owner_owns_property(uuid)   from public, anon;
revoke all on function private.visitor_contacted_me(uuid)  from public, anon;
grant execute on function private.my_owner_id()             to authenticated;
grant execute on function private.my_visitor_id()           to authenticated;
grant execute on function private.owner_owns_property(uuid) to authenticated;
grant execute on function private.visitor_contacted_me(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3.2b  Automatic rules (triggers)
-- ---------------------------------------------------------------------

-- Keep properties.updated_at fresh (used for "last updated" labels)
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.set_updated_at() from public, anon, authenticated;

drop trigger if exists properties_set_updated_at on public.properties;
create trigger properties_set_updated_at
  before update on public.properties
  for each row execute function private.set_updated_at();

-- Visit rules. Checked by the database, so the app can't break them:
--  * times must be in the future, on :00 or :30, between 9:00 and 19:30 India time
--  * seller:  requested   -> confirmed / declined / rescheduled (new time)
--             confirmed   -> completed / cancelled / rescheduled (new time)
--             rescheduled -> rescheduled (another new time) / cancelled
--  * visitor: requested / confirmed -> cancelled
--             rescheduled -> confirmed (accept the new time) / cancelled
--  * declined, completed and cancelled visits are closed for good
-- Changes made from the Supabase dashboard (no logged-in user) skip these rules.
create or replace function private.tour_booking_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_local    timestamp;
  v_owner    boolean;
  v_visitor  boolean;
  v_move     text;
begin
  if (select auth.uid()) is null then
    return new;
  end if;

  -- time-slot checks (only when the time is new or changed)
  if tg_op = 'INSERT' or new.requested_time is distinct from old.requested_time then
    v_local := new.requested_time at time zone 'Asia/Kolkata';
    if new.requested_time <= now() then
      raise exception 'Please pick a visit time in the future.';
    end if;
    if extract(minute from v_local) not in (0, 30) or extract(second from v_local) <> 0 then
      raise exception 'Visit times must start on the hour or half hour (e.g. 10:00 or 10:30).';
    end if;
    if v_local::time < time '09:00' or v_local::time > time '19:30' then
      raise exception 'Visits can be booked between 9:00 AM and 7:30 PM.';
    end if;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'requested' or new.seller_note is not null then
      raise exception 'A new visit request must start as "requested".';
    end if;
    return new;
  end if;

  -- UPDATE
  if new.status = old.status
     and new.requested_time = old.requested_time
     and new.seller_note is not distinct from old.seller_note then
    return new;                                  -- nothing changed
  end if;

  if old.status in ('declined', 'completed', 'cancelled') then
    raise exception 'This visit is already closed and cannot be changed.';
  end if;

  v_owner   := private.owner_owns_property(new.property_id);
  v_visitor := (new.visitor_id = private.my_visitor_id());
  v_move    := old.status || '->' || new.status;

  if v_owner then
    if v_move not in ('requested->confirmed', 'requested->declined', 'requested->rescheduled',
                      'confirmed->completed', 'confirmed->cancelled', 'confirmed->rescheduled',
                      'rescheduled->rescheduled', 'rescheduled->cancelled',
                      'requested->requested', 'confirmed->confirmed') then
      raise exception 'A seller cannot change a visit from % to %.', old.status, new.status;
    end if;
    if new.status = 'rescheduled' and new.requested_time = old.requested_time then
      raise exception 'To reschedule, choose a new time.';
    end if;
    if new.status <> 'rescheduled' and new.requested_time <> old.requested_time then
      raise exception 'To change the time, set the status to "rescheduled".';
    end if;
    return new;
  end if;

  if v_visitor then
    if v_move not in ('requested->cancelled', 'confirmed->cancelled',
                      'rescheduled->confirmed', 'rescheduled->cancelled') then
      raise exception 'You can only cancel a visit, or accept a new time the seller suggested.';
    end if;
    if new.requested_time <> old.requested_time
       or new.seller_note is distinct from old.seller_note then
      raise exception 'Only the seller can change the time or the note.';
    end if;
    return new;
  end if;

  raise exception 'You are not allowed to change this visit.';
end;
$$;
revoke all on function private.tour_booking_rules() from public, anon, authenticated;

drop trigger if exists tour_bookings_rules on public.tour_bookings;
create trigger tour_bookings_rules
  before insert or update on public.tour_bookings
  for each row execute function private.tour_booking_rules();

-- ---------------------------------------------------------------------
-- 3.2c  Function the app can call: which time slots are already taken?
-- Returns ONLY times (never who booked), for one published listing.
-- In supabase-js:  supabase.rpc('get_booked_slots', { p_property_id: id })
-- ---------------------------------------------------------------------
create or replace function public.get_booked_slots(p_property_id uuid)
returns table (requested_time timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select b.requested_time
  from public.tour_bookings b
  join public.properties p on p.id = b.property_id
  where b.property_id = p_property_id
    and p.status = 'published'
    and b.status in ('requested', 'confirmed', 'rescheduled')
    and b.requested_time > now()
  order by b.requested_time;
$$;
revoke all on function public.get_booked_slots(uuid) from public, anon;
grant execute on function public.get_booked_slots(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3.3  Permissions: take everything away, then give back only what's needed
-- (Column lists mean users can NEVER write id, created_at, owner/visitor
--  verification_status, or booking status unless listed here.)
-- ---------------------------------------------------------------------
revoke all on table
  public.owners, public.visitors, public.properties, public.property_images,
  public.tour_bookings, public.inquiries, public.saved_properties
from anon, authenticated;

-- owners: read own row, create own row, edit contact details (NOT verification_status)
grant select                                         on public.owners to authenticated;
grant insert (user_id, name, email, phone, about)    on public.owners to authenticated;
grant update (name, email, phone, about)             on public.owners to authenticated;

-- visitors
grant select                                         on public.visitors to authenticated;
grant insert (user_id, name, email, phone, city)     on public.visitors to authenticated;
grant update (name, email, phone, city)              on public.visitors to authenticated;

-- properties: everyone can read (RLS limits it to published); owners write
grant select on public.properties to anon, authenticated;
grant insert (owner_id, title, description, property_type, listing_type, price, bedrooms,
              bathrooms, area_sqft, city, locality, address, amenities, status,
              virtual_tour_url, cover_image_url,
              furnishing, floor_number, total_floors, parking_spots, property_age_years,
              available_from, security_deposit, maintenance_monthly, floor_plan_url, video_url)
  on public.properties to authenticated;
grant update (title, description, property_type, listing_type, price, bedrooms,
              bathrooms, area_sqft, city, locality, address, amenities, status,
              virtual_tour_url, cover_image_url,
              furnishing, floor_number, total_floors, parking_spots, property_age_years,
              available_from, security_deposit, maintenance_monthly, floor_plan_url, video_url)
  on public.properties to authenticated;
grant delete on public.properties to authenticated;

-- property_images
grant select on public.property_images to anon, authenticated;
grant insert (property_id, image_url, caption, sort_order) on public.property_images to authenticated;
grant update (image_url, caption, sort_order)              on public.property_images to authenticated;
grant delete on public.property_images to authenticated;

-- tour_bookings ("visits"): visitors create; status/time/note changes follow the trigger rules
grant select                                          on public.tour_bookings to authenticated;
grant insert (property_id, visitor_id, requested_time) on public.tour_bookings to authenticated;
grant update (status, requested_time, seller_note)    on public.tour_bookings to authenticated;

-- inquiries
grant select                                   on public.inquiries to authenticated;
grant insert (property_id, visitor_id, message) on public.inquiries to authenticated;

-- saved_properties
grant select, delete                   on public.saved_properties to authenticated;
grant insert (visitor_id, property_id) on public.saved_properties to authenticated;

-- ---------------------------------------------------------------------
-- 3.4  Policies. First remove any old policies on our tables so
--      re-running never fails with "policy already exists".
-- ---------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('owners','visitors','properties','property_images',
                        'tour_bookings','inquiries','saved_properties')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- ----- owners: only your own profile -----
create policy "owners: read own profile" on public.owners
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy "owners: create own profile" on public.owners
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "owners: edit own profile" on public.owners
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ----- visitors: only your own profile -----
create policy "visitors: read own profile" on public.visitors
  for select to authenticated
  using (user_id = (select auth.uid()));
create policy "visitors: create own profile" on public.visitors
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "visitors: edit own profile" on public.visitors
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "visitors: sellers see people who contacted them" on public.visitors
  for select to authenticated
  using (private.visitor_contacted_me(id));

-- ----- properties -----
create policy "properties: anyone reads published" on public.properties
  for select to anon, authenticated
  using (status = 'published');
create policy "properties: owner reads own (incl. drafts)" on public.properties
  for select to authenticated
  using (owner_id = (select private.my_owner_id()));
create policy "properties: owner creates own" on public.properties
  for insert to authenticated
  with check (owner_id = (select private.my_owner_id()));
create policy "properties: owner edits own" on public.properties
  for update to authenticated
  using (owner_id = (select private.my_owner_id()))
  with check (owner_id = (select private.my_owner_id()));
create policy "properties: owner deletes own" on public.properties
  for delete to authenticated
  using (owner_id = (select private.my_owner_id()));

-- ----- property_images -----
create policy "images: anyone reads images of published listings" on public.property_images
  for select to anon, authenticated
  using (exists (select 1 from public.properties p
                 where p.id = property_id and p.status = 'published'));
create policy "images: owner reads own" on public.property_images
  for select to authenticated
  using (private.owner_owns_property(property_id));
create policy "images: owner adds to own listing" on public.property_images
  for insert to authenticated
  with check (private.owner_owns_property(property_id));
create policy "images: owner edits own" on public.property_images
  for update to authenticated
  using (private.owner_owns_property(property_id))
  with check (private.owner_owns_property(property_id));
create policy "images: owner deletes own" on public.property_images
  for delete to authenticated
  using (private.owner_owns_property(property_id));

-- ----- tour_bookings -----
create policy "bookings: visitor reads own" on public.tour_bookings
  for select to authenticated
  using (visitor_id = (select private.my_visitor_id()));
create policy "bookings: owner reads bookings for own listings" on public.tour_bookings
  for select to authenticated
  using (private.owner_owns_property(property_id));
create policy "bookings: visitor books as themselves" on public.tour_bookings
  for insert to authenticated
  with check (
    visitor_id = (select private.my_visitor_id())
    and exists (select 1 from public.properties p
                where p.id = property_id and p.status = 'published')
  );
-- Who may update: the seller of the listing, or the visitor who booked.
-- WHAT they may change is enforced by the tour_booking_rules trigger above.
create policy "bookings: seller or booking visitor can update" on public.tour_bookings
  for update to authenticated
  using (private.owner_owns_property(property_id)
         or visitor_id = (select private.my_visitor_id()))
  with check (private.owner_owns_property(property_id)
              or visitor_id = (select private.my_visitor_id()));

-- ----- inquiries -----
create policy "inquiries: visitor reads own" on public.inquiries
  for select to authenticated
  using (visitor_id = (select private.my_visitor_id()));
create policy "inquiries: owner reads inquiries for own listings" on public.inquiries
  for select to authenticated
  using (private.owner_owns_property(property_id));
create policy "inquiries: visitor sends as themselves" on public.inquiries
  for insert to authenticated
  with check (
    visitor_id = (select private.my_visitor_id())
    and exists (select 1 from public.properties p
                where p.id = property_id and p.status = 'published')
  );

-- ----- saved_properties -----
create policy "saved: visitor reads own" on public.saved_properties
  for select to authenticated
  using (visitor_id = (select private.my_visitor_id()));
create policy "saved: visitor saves as themselves" on public.saved_properties
  for insert to authenticated
  with check (
    visitor_id = (select private.my_visitor_id())
    and exists (select 1 from public.properties p
                where p.id = property_id and p.status = 'published')
  );
create policy "saved: visitor removes own" on public.saved_properties
  for delete to authenticated
  using (visitor_id = (select private.my_visitor_id()));

-- ---------------------------------------------------------------------
-- 3.5  Public view: published listings + owner's NAME only
-- This view runs with its creator's rights on purpose (security definer view)
-- so it can show the owner's name even though the owners table is private.
-- That's safe because the view itself only returns published rows
-- and never includes the owner's email or phone.
-- ---------------------------------------------------------------------
drop view if exists public.properties_feed;
create view public.properties_feed
with (security_invoker = false)
as
select
  p.id, p.title, p.description, p.property_type, p.listing_type, p.price,
  p.bedrooms, p.bathrooms, p.area_sqft, p.city, p.locality, p.address,
  p.amenities, p.cover_image_url, p.floor_plan_url, p.video_url,
  p.furnishing, p.floor_number, p.total_floors, p.parking_spots,
  p.property_age_years, p.available_from, p.security_deposit, p.maintenance_monthly,
  p.created_at, p.updated_at,
  p.owner_id,
  o.name as owner_name
from public.properties p
join public.owners o on o.id = p.owner_id
where p.status = 'published';

revoke all on public.properties_feed from anon, authenticated;
grant select on public.properties_feed to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3.6  Storage buckets + upload rules
-- File paths must look like:  <auth user id>/<file name>
--   e.g. 6f1c...-....-..../aadhaar-front.jpg
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('owner-documents', 'owner-documents', false, 10485760,   -- 10 MB, PRIVATE
     array['application/pdf', 'image/jpeg', 'image/png']),
  ('property-images', 'property-images', true, 5242880,     -- 5 MB, PUBLIC
     array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "owner-documents: read own folder"   on storage.objects;
drop policy if exists "owner-documents: upload own folder" on storage.objects;
drop policy if exists "owner-documents: update own folder" on storage.objects;
drop policy if exists "owner-documents: delete own folder" on storage.objects;
drop policy if exists "property-images: read own folder"   on storage.objects;
drop policy if exists "property-images: upload own folder" on storage.objects;
drop policy if exists "property-images: update own folder" on storage.objects;
drop policy if exists "property-images: delete own folder" on storage.objects;

-- Private documents: only the person whose folder it is can see or change files
create policy "owner-documents: read own folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'owner-documents'
         and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "owner-documents: upload own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'owner-documents'
              and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "owner-documents: update own folder" on storage.objects
  for update to authenticated
  using (bucket_id = 'owner-documents'
         and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'owner-documents'
              and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "owner-documents: delete own folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'owner-documents'
         and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Property photos: anyone can VIEW them via the public URL (public bucket),
-- but you can only upload / replace / delete inside your own folder.
create policy "property-images: read own folder" on storage.objects
  for select to authenticated
  using (bucket_id = 'property-images'
         and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "property-images: upload own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'property-images'
              and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "property-images: update own folder" on storage.objects
  for update to authenticated
  using (bucket_id = 'property-images'
         and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'property-images'
              and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "property-images: delete own folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'property-images'
         and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
