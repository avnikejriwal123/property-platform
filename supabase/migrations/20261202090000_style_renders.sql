-- Aangan Part 3: AI interior visualizer.
--  * table style_renders = every AI picture we have made (also used as the reuse cache).
--    Anyone can READ renders of published listings. Nobody can add/change/delete from the app:
--    only the Edge Function "visualize-room" writes, using Supabase's own server-side credentials.
--  * storage bucket "style-renders": public read, NO uploads from the app.
begin;

create table public.style_renders (
  id            uuid primary key default gen_random_uuid(),
  property_id   uuid not null references public.properties (id) on delete cascade,
  room          text not null check (room in ('living', 'bedroom', 'kitchen')),
  style         text not null check (style in ('premium', 'minimal', 'boho', 'traditional_indian', 'scandinavian', 'modern_luxury')),
  wall_colour   text,
  custom_prompt text check (custom_prompt is null or char_length(custom_prompt) <= 150),
  mode          text not null check (mode in ('sale', 'rent')),
  image_url     text not null,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint style_renders_unique unique nulls not distinct (property_id, room, style, wall_colour, custom_prompt)
);
create index style_renders_property_idx on public.style_renders (property_id, room);
create index style_renders_user_day_idx on public.style_renders (created_by, created_at);

alter table public.style_renders enable row level security;
revoke all on table public.style_renders from anon, authenticated;
grant select on public.style_renders to anon, authenticated;

create policy "style_renders: anyone reads renders of published listings" on public.style_renders
  for select to anon, authenticated
  using (exists (select 1 from public.properties p where p.id = property_id and p.status = 'published'));
-- (no insert / update / delete policies: the app cannot write here)

-- Storage bucket: public read, no uploads from the app (the Edge Function uploads with server-side credentials)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('style-renders', 'style-renders', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "style-renders: public read" on storage.objects;
create policy "style-renders: public read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'style-renders');

commit;
