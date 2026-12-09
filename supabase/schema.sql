-- Happy Birthday database setup.
-- Run this once in Supabase: SQL Editor -> New query -> paste all of this -> Run.
-- Safe to run again: it only creates what is missing and replaces the rules.

-- People ------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  birthday text not null check (birthday ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'), -- MM-DD, no year
  created_at timestamptz not null default now()
);

-- Circles: a family, friend group or team ----------------------------------
create table if not exists public.circles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 32),
  code text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);

-- "I've got this one": one claim per person per birthday year ---------------
create table if not exists public.claims (
  target uuid not null references auth.users (id) on delete cascade,
  year int not null,
  by_user uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (target, year)
);

-- Gifts and pay-it-forward chains -----------------------------------------
create table if not exists public.gifts (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('coffee','beer','cupcake','flowers','book','custom','local')),
  label text not null default '' check (char_length(label) <= 120),
  note text not null default '' check (char_length(note) <= 280),
  amount int not null default 0 check (amount between 0 and 500),
  spot jsonb,                       -- for "money to spend there": {name, address, place_id}
  chain uuid not null,              -- id of the first gift in the chain
  thanked boolean not null default false,
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index if not exists gifts_chain on public.gifts (chain);

-- Helpers ------------------------------------------------------------------
create or replace function public.shares_circle(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select a = b or exists (
    select 1 from members m1 join members m2 on m1.circle_id = m2.circle_id
    where m1.user_id = a and m2.user_id = b);
$$;

create or replace function public.is_member(c uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where circle_id = c and user_id = auth.uid());
$$;

-- Join a circle by its invite code (codes are not readable otherwise).
create or replace function public.join_circle(invite text)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select id into cid from circles where code = upper(trim(invite));
  if cid is null then return null; end if;
  insert into members (circle_id, user_id) values (cid, auth.uid()) on conflict do nothing;
  return cid;
end $$;

-- Start a circle and join it in one step.
create or replace function public.create_circle(circle_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare cid uuid; c text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  loop
    c := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from circles where code = c);
  end loop;
  insert into circles (name, code, created_by) values (trim(circle_name), c, auth.uid()) returning id into cid;
  insert into members (circle_id, user_id) values (cid, auth.uid());
  return cid;
end $$;

-- Thanking only flips "thanked" on a gift sent to you.
create or replace function public.thank_gift(gift uuid)
returns void language sql security definer set search_path = public as $$
  update gifts set thanked = true where id = gift and to_user = auth.uid();
$$;

-- Row level security: people only see their own circles --------------------
alter table public.profiles enable row level security;
alter table public.circles enable row level security;
alter table public.members enable row level security;
alter table public.claims enable row level security;
alter table public.gifts enable row level security;

drop policy if exists "see circle people" on public.profiles;
drop policy if exists "write own profile" on public.profiles;
drop policy if exists "update own profile" on public.profiles;
create policy "see circle people" on public.profiles for select using (public.shares_circle(auth.uid(), id));
create policy "write own profile" on public.profiles for insert with check (id = auth.uid());
create policy "update own profile" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "see my circles" on public.circles;
create policy "see my circles" on public.circles for select using (public.is_member(id));

drop policy if exists "see circle members" on public.members;
drop policy if exists "leave a circle" on public.members;
create policy "see circle members" on public.members for select using (public.is_member(circle_id));
create policy "leave a circle" on public.members for delete using (user_id = auth.uid());

drop policy if exists "see claims in my circles" on public.claims;
drop policy if exists "claim in my circles" on public.claims;
drop policy if exists "undo my claim" on public.claims;
create policy "see claims in my circles" on public.claims for select using (public.shares_circle(auth.uid(), target));
create policy "claim in my circles" on public.claims for insert with check (by_user = auth.uid() and target <> auth.uid() and public.shares_circle(auth.uid(), target));
create policy "undo my claim" on public.claims for delete using (by_user = auth.uid());

drop policy if exists "see gifts in my circles" on public.gifts;
drop policy if exists "send gifts in my circles" on public.gifts;
create policy "see gifts in my circles" on public.gifts for select using (public.shares_circle(auth.uid(), from_user) or public.shares_circle(auth.uid(), to_user));
create policy "send gifts in my circles" on public.gifts for insert with check (from_user = auth.uid() and public.shares_circle(auth.uid(), to_user));

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.circles, public.members, public.claims, public.gifts to authenticated;
grant execute on function public.shares_circle(uuid, uuid), public.is_member(uuid) to authenticated;
grant execute on function public.join_circle(text), public.create_circle(text), public.thank_gift(uuid) to authenticated;

-- Live updates in the app ---------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','circles','members','claims','gifts'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Group gifts and gift codes (also in supabase/group-gifts.sql) ------------

-- Every gift gets a code that shows on the recipient's gift card.
-- (A placeholder until real prepaid cards arrive; real card numbers will never be stored here.)
alter table public.gifts add column if not exists code text default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 12));
update public.gifts set code = upper(substr(md5(random()::text || id::text), 1, 12)) where code is null;
alter table public.gifts add column if not exists pot uuid;
alter table public.gifts drop constraint if exists gifts_amount_check;
alter table public.gifts add constraint gifts_amount_check check (amount between 0 and 2000);

-- A group gift: friends chip in toward money to spend at one place ----------
create table if not exists public.pots (
  id uuid primary key default gen_random_uuid(),
  to_user uuid not null references auth.users (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  spot jsonb not null,              -- {name, address, place_id}
  goal int not null check (goal between 5 and 2000),
  note text not null default '' check (char_length(note) <= 280),
  gift uuid,                        -- set once it is sent
  created_at timestamptz not null default now(),
  check (to_user <> created_by)
);

create table if not exists public.chips (
  pot uuid not null references public.pots (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount int not null check (amount between 1 and 500),
  note text not null default '' check (char_length(note) <= 140),
  created_at timestamptz not null default now(),
  primary key (pot, user_id)
);

-- Who can see a group gift: the birthday person's circle while it's being
-- collected (never the birthday person, so it stays a surprise), and the
-- birthday person once it has been sent.
create or replace function public.can_see_pot(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from pots where id = p and (
    (to_user <> auth.uid() and shares_circle(auth.uid(), to_user)) or
    (to_user = auth.uid() and gift is not null)));
$$;

-- Who can chip in: the birthday person's circle, while it's still open.
create or replace function public.can_chip(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from pots where id = p and gift is null
    and to_user <> auth.uid() and shares_circle(auth.uid(), to_user));
$$;

-- The person who started it sends it: it becomes one gift from everyone.
create or replace function public.send_pot(p uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare r pots; total int; gid uuid := gen_random_uuid();
begin
  select * into r from pots where id = p and created_by = auth.uid() and gift is null for update;
  if r.id is null then raise exception 'not your group gift, or already sent'; end if;
  select coalesce(sum(amount), 0) into total from chips where pot = p;
  if total < 1 then raise exception 'nobody has chipped in yet'; end if;
  insert into gifts (id, from_user, to_user, kind, label, note, amount, spot, chain, pot)
  values (gid, r.created_by, r.to_user, 'local',
          left('$' || total || ' to spend at ' || coalesce(r.spot->>'name', 'a local spot'), 120),
          r.note, least(total, 2000), r.spot, gid, p);
  update pots set gift = gid where id = p;
  return gid;
end $$;

alter table public.pots enable row level security;
alter table public.chips enable row level security;

drop policy if exists "see group gifts" on public.pots;
drop policy if exists "start a group gift" on public.pots;
drop policy if exists "cancel my group gift" on public.pots;
create policy "see group gifts" on public.pots for select using (public.can_see_pot(id));
create policy "start a group gift" on public.pots for insert with check (
  created_by = auth.uid() and to_user <> auth.uid() and gift is null and public.shares_circle(auth.uid(), to_user));
create policy "cancel my group gift" on public.pots for delete using (created_by = auth.uid() and gift is null);

drop policy if exists "see chip-ins" on public.chips;
drop policy if exists "chip in" on public.chips;
drop policy if exists "change my chip-in" on public.chips;
drop policy if exists "take back my chip-in" on public.chips;
create policy "see chip-ins" on public.chips for select using (public.can_see_pot(pot));
create policy "chip in" on public.chips for insert with check (user_id = auth.uid() and public.can_chip(pot));
create policy "change my chip-in" on public.chips for update using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_chip(pot));
create policy "take back my chip-in" on public.chips for delete using (user_id = auth.uid() and public.can_chip(pot));

grant select, insert, update, delete on public.pots, public.chips to authenticated;
grant execute on function public.can_see_pot(uuid), public.can_chip(uuid), public.send_pot(uuid) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['pots','chips'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
