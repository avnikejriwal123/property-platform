-- Aangan Part 4: seller verification (DEMO) + AI description limit log.
-- ADDS only: two tables, one counter table, two functions, and one new column (owner_verified) in the public listings view.
begin;

-- ---------- verification requests + documents ----------
create table public.verification_requests (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.owners (id) on delete cascade,
  property_id uuid references public.properties (id) on delete set null,
  status      text not null default 'submitted' check (status in ('submitted', 'checking', 'verified', 'needs_review', 'rejected')),
  checks      jsonb not null default '{}'::jsonb check (pg_column_size(checks) < 2000),   -- pass / fail / manual results ONLY (never document text or ID numbers)
  reason      text check (reason is null or char_length(reason) <= 200),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
create index verification_requests_owner_idx on public.verification_requests (owner_id, created_at desc);

create table public.verification_documents (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid not null references public.verification_requests (id) on delete cascade,
  doc_type     text not null check (doc_type in ('ownership', 'id_proof')),
  storage_path text not null,
  file_name    text not null check (char_length(file_name) <= 200),
  mime_type    text,
  size_bytes   bigint check (size_bytes is null or size_bytes <= 10485760),
  created_at   timestamptz not null default now(),
  unique (request_id, doc_type)
);

alter table public.verification_requests  enable row level security;
alter table public.verification_documents enable row level security;
revoke all on table public.verification_requests, public.verification_documents from anon, authenticated;
grant select on public.verification_requests to authenticated;
grant insert (owner_id, property_id) on public.verification_requests to authenticated;        -- status/checks can NOT be written by the app
grant select on public.verification_documents to authenticated;
grant insert (request_id, doc_type, storage_path, file_name, mime_type, size_bytes) on public.verification_documents to authenticated;

create policy "verification: owner reads own requests" on public.verification_requests
  for select to authenticated using (owner_id = private.my_owner_id());
create policy "verification: owner creates own request" on public.verification_requests
  for insert to authenticated with check (owner_id = private.my_owner_id());
create policy "verification docs: owner reads own" on public.verification_documents
  for select to authenticated using (exists (select 1 from public.verification_requests r where r.id = request_id and r.owner_id = private.my_owner_id()));
create policy "verification docs: owner adds to own open request" on public.verification_documents
  for insert to authenticated with check (
    exists (select 1 from public.verification_requests r where r.id = request_id and r.owner_id = private.my_owner_id() and r.status in ('submitted', 'checking'))
    and storage_path like (select auth.uid())::text || '/' || request_id::text || '/%');
-- (no update or delete policies: nobody changes a request from the app)

-- ---------- the ONLY way a request becomes verified ----------
create or replace function private.finish_verification(p_request uuid, p_checks jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := private.my_owner_id();
  v_req   public.verification_requests%rowtype;
  v_docs  int;
  v_keys  text[] := array['file_ok', 'readable', 'name_match', 'address_match', 'no_id_stored'];
  v_clean jsonb := '{}'::jsonb;
  k       text;
  v       text;
  v_ok    boolean := true;
  v_reason text := null;
begin
  select * into v_req from public.verification_requests where id = p_request and owner_id = v_owner;
  if not found then raise exception 'Verification request not found'; end if;
  if v_req.status in ('verified', 'rejected') then return v_req.status; end if;
  select count(distinct doc_type) into v_docs from public.verification_documents where request_id = p_request;
  if v_docs < 2 then raise exception 'Both documents (ownership proof and ID proof) are needed'; end if;
  foreach k in array v_keys loop
    v := coalesce(p_checks ->> k, 'fail');
    if v not in ('pass', 'fail', 'manual') then v := 'fail'; end if;
    v_clean := v_clean || jsonb_build_object(k, v);
    if v <> 'pass' then
      v_ok := false;
      if v_reason is null then
        v_reason := case k when 'file_ok' then 'A file type or size was not accepted.' when 'readable' then 'A document could not be read automatically.'
                          when 'name_match' then 'The owner name in the documents does not match your profile name.'
                          when 'address_match' then 'The city or address in the documents does not match the listing.'
                          else 'A check did not pass.' end;
        if v = 'manual' then v_reason := 'Image documents need a manual review.'; end if;
      end if;
    end if;
  end loop;
  update public.verification_requests
     set status = case when v_ok then 'verified' else 'needs_review' end, checks = v_clean, reason = v_reason, decided_at = now()
   where id = p_request;
  if v_ok then update public.owners set verification_status = 'demo_verified' where id = v_owner; end if;
  return case when v_ok then 'verified' else 'needs_review' end;
end;
$$;
revoke all on function private.finish_verification(uuid, jsonb) from public, anon;
grant execute on function private.finish_verification(uuid, jsonb) to authenticated;

create or replace function public.submit_verification_result(p_request uuid, p_checks jsonb)
returns text
language sql
security invoker
set search_path = ''
as $$ select private.finish_verification(p_request, p_checks) $$;
revoke all on function public.submit_verification_result(uuid, jsonb) from public, anon;
grant execute on function public.submit_verification_result(uuid, jsonb) to authenticated;

-- ---------- AI description limit (20 a day per user), written by the Edge Function only ----------
create table public.ai_usage (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null,
  created_at timestamptz not null default now()
);
create index ai_usage_user_day_idx on public.ai_usage (user_id, kind, created_at);
alter table public.ai_usage enable row level security;
revoke all on table public.ai_usage from anon, authenticated;
grant select, insert on public.ai_usage to service_role;

-- ---------- public listings view: + owner_verified ----------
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
  p.is_demo,
  p.featured_rank,
  (o.verification_status in ('verified', 'demo_verified')) as owner_verified
from public.properties p
join public.owners o on o.id = p.owner_id
where p.status = 'published';

revoke all on public.properties_feed from anon, authenticated;
grant select on public.properties_feed to anon, authenticated;

commit;
