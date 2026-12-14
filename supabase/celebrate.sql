-- Local favorites + community pulse. Safe to run more than once.

-- 1. Each person's local favorites: up to 5 places they love, shown to friends near their birthday.
alter table public.profiles add column if not exists favorites jsonb not null default '[]'::jsonb;
alter table public.profiles drop constraint if exists profiles_favorites_check;
alter table public.profiles add constraint profiles_favorites_check
  check (jsonb_typeof(favorites) = 'array' and jsonb_array_length(favorites) <= 5 and pg_column_size(favorites) <= 6000);

-- 2. Community pulse: totals only, never who or what. Counts this month's gifts at local shops
--    in YOUR town (matched on your zip code, or the city part of "Asbury Park, NJ").
create or replace function public.community_pulse()
returns json language sql stable security definer set search_path = public as $$
  with me as (
    select coalesce(area, '') as area from profiles where id = auth.uid()
  ), k as (
    select case when area ~ '^\d{5}' then substring(area from '^\d{5}')
                else replace(replace(trim(split_part(area, ',', 1)), '%', ''), '_', '') end as key
    from me
  ), g as (
    select gf.to_user, gf.amount, coalesce(gf.spot->>'place_id', gf.spot->>'name') as shop
    from gifts gf, k
    where length(k.key) >= 3
      and gf.kind = 'local' and gf.spot ? 'name' and not (gf.spot ? 'product')
      and gf.created_at >= date_trunc('month', now())
      and (gf.deliver_at is null or gf.deliver_at <= now())
      and coalesce(gf.spot->>'address', '') ilike '%' || k.key || '%'
  )
  select json_build_object(
    'area', (select key from k),
    'birthdays', (select count(distinct to_user) from g),
    'dollars', (select coalesce(sum(amount), 0) from g),
    'shops', (select count(distinct shop) from g));
$$;
revoke all on function public.community_pulse() from public;
grant execute on function public.community_pulse() to authenticated;
