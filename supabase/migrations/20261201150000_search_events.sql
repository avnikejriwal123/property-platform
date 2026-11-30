-- Aangan Part 2: search_events = our own analytics of what people search for (typed or spoken).
-- Anyone (logged in or not) can ADD a row; nobody can read, change or delete rows from the app.
-- You can read it in the Supabase dashboard (Table editor / SQL editor).
begin;

create table public.search_events (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid references auth.users (id) on delete set null,
  query_text     text not null check (char_length(query_text) between 1 and 300),
  parsed_filters jsonb not null default '{}'::jsonb check (pg_column_size(parsed_filters) < 4000),
  source         text not null check (source in ('voice', 'text')),
  result_count   integer check (result_count >= 0),
  created_at     timestamptz not null default now()
);

alter table public.search_events enable row level security;

revoke all on table public.search_events from anon, authenticated;
grant insert (user_id, query_text, parsed_filters, source, result_count) on public.search_events to anon, authenticated;

create policy "search_events: anyone can add" on public.search_events
  for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

commit;
