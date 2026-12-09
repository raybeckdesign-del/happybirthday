-- Where each person lives (city or zip code), so friends see gift spots near them.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
alter table public.profiles add column if not exists area text;
alter table public.profiles drop constraint if exists profiles_area_check;
alter table public.profiles add constraint profiles_area_check check (area is null or char_length(area) between 3 and 40);
