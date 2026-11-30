-- The Edge Function "visualize-room" saves renders with Supabase's server-side role.
-- That role needs permission on this one table only (it can read and add rows, nothing else).
grant select, insert on public.style_renders to service_role;
