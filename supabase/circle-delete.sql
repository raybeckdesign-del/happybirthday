-- Let the person who started a circle delete it (everyone in it is removed from it;
-- gifts and claims between people stay). Anyone can already leave a circle.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
drop policy if exists "delete my circle" on public.circles;
create policy "delete my circle" on public.circles for delete using (created_by = auth.uid());
