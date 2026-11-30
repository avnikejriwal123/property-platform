-- Removes the old, unused column properties.virtual_tour_url (replaced by the tour_scenes table; no row used it and no code reads it).
alter table public.properties drop column if exists virtual_tour_url;
