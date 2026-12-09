-- Friends: find people by name or @username and add them.
-- Run once in Supabase: SQL Editor -> New query -> paste all of this -> Run.
-- Safe to run again.

-- A @username so friends can find you (lowercase letters, numbers, _ and .).
alter table public.profiles add column if not exists username text;
alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles add constraint profiles_username_check check (username ~ '^[a-z0-9_.]{3,20}$');
create unique index if not exists profiles_username_key on public.profiles (username);

-- One row per pair of people, stored with the smaller id first.
create table if not exists public.friendships (
  a uuid not null references auth.users (id) on delete cascade,
  b uuid not null references auth.users (id) on delete cascade,
  requested_by uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b),
  check (requested_by in (a, b))
);

-- Friends count like sharing a circle: they see each other's birthdays,
-- claims and gifts, and can send each other gifts.
create or replace function public.shares_circle(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select a = b
    or exists (select 1 from members m1 join members m2 on m1.circle_id = m2.circle_id
               where m1.user_id = a and m2.user_id = b)
    or exists (select 1 from friendships f where f.status = 'accepted'
               and f.a = least(shares_circle.a, shares_circle.b) and f.b = greatest(shares_circle.a, shares_circle.b));
$$;

-- Search by name or @username. Shows only name and username, never birthdays.
create or replace function public.search_people(q text)
returns table (id uuid, name text, username text)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.username from profiles p
  where auth.uid() is not null and p.id <> auth.uid() and char_length(trim(q)) >= 2
    and (p.username = lower(trim(leading '@' from trim(q)))
         or p.username like lower(trim(leading '@' from trim(q))) || '%'
         or p.name ilike '%' || trim(q) || '%')
  order by (p.username = lower(trim(leading '@' from trim(q)))) desc, p.name
  limit 20;
$$;

-- Your friend requests and friends, with names.
create or replace function public.my_friends()
returns table (other uuid, name text, username text, status text, incoming boolean)
language sql stable security definer set search_path = public as $$
  select case when f.a = auth.uid() then f.b else f.a end, p.name, p.username, f.status, f.requested_by <> auth.uid()
  from friendships f join profiles p on p.id = case when f.a = auth.uid() then f.b else f.a end
  where auth.uid() in (f.a, f.b);
$$;

-- Ask to be friends. If they already asked you, you're now friends.
create or replace function public.add_friend(target uuid)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); f friendships;
begin
  if me is null then raise exception 'not signed in'; end if;
  if target is null or target = me or not exists (select 1 from profiles where id = target) then raise exception 'no such person'; end if;
  select * into f from friendships where a = least(me, target) and b = greatest(me, target);
  if f.a is null then
    insert into friendships (a, b, requested_by) values (least(me, target), greatest(me, target), me);
    return 'requested';
  end if;
  if f.status = 'pending' and f.requested_by = target then
    update friendships set status = 'accepted' where a = f.a and b = f.b;
    return 'accepted';
  end if;
  return f.status;
end $$;

alter table public.friendships enable row level security;
drop policy if exists "see my friendships" on public.friendships;
drop policy if exists "remove or decline" on public.friendships;
create policy "see my friendships" on public.friendships for select using (auth.uid() in (a, b));
create policy "remove or decline" on public.friendships for delete using (auth.uid() in (a, b));

grant select, delete on public.friendships to authenticated;
grant execute on function public.search_people(text), public.my_friends(), public.add_friend(uuid) to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'friendships') then
    alter publication supabase_realtime add table public.friendships;
  end if;
end $$;
