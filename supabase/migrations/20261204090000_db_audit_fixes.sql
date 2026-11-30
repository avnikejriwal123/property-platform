-- Database audit fixes (Supabase advisor warnings). Behaviour stays the same: the same people can read the same rows.
-- 1) one SELECT policy per role and table (the advisor flagged "multiple permissive policies")
-- 2) search_events policy: auth.uid() wrapped in (select ...) so it is evaluated once, not per row
-- 3) public.rls_auto_enable() is a Supabase helper for an event trigger: nobody should call it through the API
begin;

-- ---------- 2) search_events ----------
drop policy if exists "search_events: anyone can add" on public.search_events;
create policy "search_events: anyone can add" on public.search_events
  for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));

-- ---------- 3) helper function: not callable from the API ----------
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- ---------- 1) merge SELECT policies ----------
-- Tables where guests may read published rows AND owners may read their own: guests (anon) get one policy, signed-in users get one.
drop policy if exists "properties: anyone reads published" on public.properties;
drop policy if exists "properties: owner reads own (incl. drafts)" on public.properties;
create policy "properties: guests read published" on public.properties for select to anon using (status = 'published');
create policy "properties: read published or own" on public.properties for select to authenticated
  using (status = 'published' or owner_id = (select private.my_owner_id()));

drop policy if exists "images: anyone reads images of published listings" on public.property_images;
drop policy if exists "images: owner reads own" on public.property_images;
create policy "images: guests read published listings" on public.property_images for select to anon
  using (exists (select 1 from public.properties p where p.id = property_images.property_id and p.status = 'published'));
create policy "images: read published or own" on public.property_images for select to authenticated
  using (private.owner_owns_property(property_id) or exists (select 1 from public.properties p where p.id = property_images.property_id and p.status = 'published'));

drop policy if exists "panoramas: anyone reads panoramas of published listings" on public.property_panoramas;
drop policy if exists "panoramas: owner reads own" on public.property_panoramas;
create policy "panoramas: guests read published listings" on public.property_panoramas for select to anon
  using (exists (select 1 from public.properties p where p.id = property_panoramas.property_id and p.status = 'published'));
create policy "panoramas: read published or own" on public.property_panoramas for select to authenticated
  using (private.owner_owns_property(property_id) or exists (select 1 from public.properties p where p.id = property_panoramas.property_id and p.status = 'published'));

drop policy if exists "scenes: anyone reads scenes of published listings" on public.tour_scenes;
drop policy if exists "scenes: owner reads own" on public.tour_scenes;
create policy "scenes: guests read published listings" on public.tour_scenes for select to anon
  using (exists (select 1 from public.properties p where p.id = tour_scenes.property_id and p.status = 'published'));
create policy "scenes: read published or own" on public.tour_scenes for select to authenticated
  using (private.owner_owns_property(property_id) or exists (select 1 from public.properties p where p.id = tour_scenes.property_id and p.status = 'published'));

-- Tables where two signed-in groups may read (the visitor who made it, and the seller it concerns): one policy with OR
drop policy if exists "inquiries: owner reads inquiries for own listings" on public.inquiries;
drop policy if exists "inquiries: visitor reads own" on public.inquiries;
create policy "inquiries: visitor or seller reads" on public.inquiries for select to authenticated
  using (visitor_id = (select private.my_visitor_id()) or private.owner_owns_property(property_id));

drop policy if exists "bookings: owner reads bookings for own listings" on public.tour_bookings;
drop policy if exists "bookings: visitor reads own" on public.tour_bookings;
create policy "bookings: visitor or seller reads" on public.tour_bookings for select to authenticated
  using (visitor_id = (select private.my_visitor_id()) or private.owner_owns_property(property_id));

drop policy if exists "visit events: owner reads for own listings" on public.visit_events;
drop policy if exists "visit events: visitor reads own" on public.visit_events;
create policy "visit events: visitor or seller reads" on public.visit_events for select to authenticated
  using (exists (select 1 from public.tour_bookings b where b.id = visit_events.booking_id
                 and (b.visitor_id = (select private.my_visitor_id()) or private.owner_owns_property(b.property_id))));

drop policy if exists "visitors: read own profile" on public.visitors;
drop policy if exists "visitors: sellers see people who contacted them" on public.visitors;
create policy "visitors: own profile or people who contacted me" on public.visitors for select to authenticated
  using (user_id = (select auth.uid()) or private.visitor_contacted_me(id));

-- ---------- documentation inside the database ----------
comment on view public.properties_feed is
  'Public listings: published homes only, with the owner''s NAME (and verified flag) but no other owner data. Deliberately SECURITY DEFINER (security_invoker=false): guests cannot read the owners table, so the view reads it on their behalf. It only selects safe columns and only rows with status = published.';
comment on function public.record_view(uuid) is 'Adds 1 to a published listing''s view count. Deliberately callable by guests (page views). Cannot read or change anything else.';
comment on function public.get_booked_slots(uuid) is 'Returns ONLY the times already booked for one published listing (never who booked). Callable by signed-in users.';

commit;
