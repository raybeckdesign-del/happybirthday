-- Newer Supabase projects do not give signed-in users access to new tables
-- automatically. This lets the app reach its tables; the row level security
-- rules in schema.sql still decide which rows each person can see.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.circles, public.members, public.claims, public.gifts to authenticated;
grant execute on function public.shares_circle(uuid, uuid), public.is_member(uuid) to authenticated;
