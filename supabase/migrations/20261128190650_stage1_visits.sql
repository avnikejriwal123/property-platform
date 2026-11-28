-- =====================================================================
-- VISITS: store the full detail of a scheduled visit + a history of changes.
-- Adds things only; deletes NOTHING. Safe to run more than once.
--   * tour_bookings gets: visit_type, guests, visitor_note, updated_at
--   * new table visit_events: one row each time a visit is requested,
--     confirmed, rescheduled, declined, completed or cancelled
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 1. More detail on each visit (the visitor chooses these when booking)
-- ---------------------------------------------------------------------
alter table public.tour_bookings
  add column if not exists visit_type   text not null default 'in_person'
      check (visit_type in ('in_person', 'video')),
  add column if not exists guests       smallint not null default 1
      check (guests between 1 and 10),
  add column if not exists visitor_note text
      check (visitor_note is null or char_length(visitor_note) <= 500),
  add column if not exists updated_at   timestamptz not null default now();

-- Visitors may fill these in when they book (they cannot change them afterwards)
grant insert (visit_type, guests, visitor_note) on public.tour_bookings to authenticated;

-- updated_at changes only when the visit really changes
create or replace function private.touch_booking()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.touch_booking() from public, anon, authenticated;

drop trigger if exists tour_bookings_touch on public.tour_bookings;
create trigger tour_bookings_touch
  before update on public.tour_bookings
  for each row execute function private.touch_booking();

-- ---------------------------------------------------------------------
-- 2. visit_events: the history of every visit (who did what, and when)
--    Written ONLY by the trigger below; nobody can insert, edit or delete rows.
-- ---------------------------------------------------------------------
create table if not exists public.visit_events (
  id         uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.tour_bookings (id) on delete cascade,
  event      text not null
             check (event in ('requested', 'confirmed', 'rescheduled', 'declined', 'completed', 'cancelled')),
  actor      text not null check (actor in ('visitor', 'seller', 'system')),
  visit_time timestamptz not null,               -- the visit time at that moment
  note       text,                               -- the seller's note, if any
  created_at timestamptz not null default now()
);
create index if not exists visit_events_booking_idx on public.visit_events (booking_id, created_at);

alter table public.visit_events enable row level security;

revoke all on table public.visit_events from anon, authenticated;
grant select on public.visit_events to authenticated;

drop policy if exists "visit events: visitor reads own" on public.visit_events;
drop policy if exists "visit events: owner reads for own listings" on public.visit_events;

create policy "visit events: visitor reads own" on public.visit_events
  for select to authenticated
  using (exists (select 1 from public.tour_bookings b
                 where b.id = booking_id and b.visitor_id = (select private.my_visitor_id())));
create policy "visit events: owner reads for own listings" on public.visit_events
  for select to authenticated
  using (exists (select 1 from public.tour_bookings b
                 where b.id = booking_id and private.owner_owns_property(b.property_id)));

-- The trigger that records the history
create or replace function private.log_visit_event()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_actor text;
begin
  if tg_op = 'UPDATE'
     and new.status = old.status
     and new.requested_time = old.requested_time
     and new.seller_note is not distinct from old.seller_note then
    return new;                                   -- nothing worth recording
  end if;

  if (select auth.uid()) is null then
    v_actor := 'system';
  elsif private.owner_owns_property(new.property_id) then
    v_actor := 'seller';
  else
    v_actor := 'visitor';
  end if;

  insert into public.visit_events (booking_id, event, actor, visit_time, note)
  values (new.id, new.status, v_actor, new.requested_time, new.seller_note);
  return new;
end;
$$;
revoke all on function private.log_visit_event() from public, anon, authenticated;

drop trigger if exists tour_bookings_log on public.tour_bookings;
create trigger tour_bookings_log
  after insert or update on public.tour_bookings
  for each row execute function private.log_visit_event();

-- Give the visits that already exist a first history entry
insert into public.visit_events (booking_id, event, actor, visit_time, note, created_at)
select b.id, b.status, 'system', b.requested_time, b.seller_note, b.created_at
from public.tour_bookings b
where not exists (select 1 from public.visit_events e where e.booking_id = b.id);

commit;
