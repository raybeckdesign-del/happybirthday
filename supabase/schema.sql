-- Wevalla database setup.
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

-- Friends (also in supabase/friends.sql) -------------------------------------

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

-- Deleting circles (also in supabase/circle-delete.sql) ----------------------
drop policy if exists "delete my circle" on public.circles;
create policy "delete my circle" on public.circles for delete using (created_by = auth.uid());

-- Home area (also in supabase/area.sql) -------------------------------------
alter table public.profiles add column if not exists area text;
alter table public.profiles drop constraint if exists profiles_area_check;
alter table public.profiles add constraint profiles_area_check check (area is null or char_length(area) between 3 and 40);

-- Payments with Venmo / PayPal (also in supabase/payments.sql) --------------

alter table public.gifts add column if not exists paid_at timestamptz;
alter table public.chips add column if not exists paid_at timestamptz;

-- One row per PayPal/Venmo order. Only the server (api/pay.js) writes here.
create table if not exists public.payments (
  id text primary key,                                   -- PayPal order id
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('gift', 'chip')),
  ref uuid not null,                                     -- the gift id, or the group gift (pot) id
  amount int not null check (amount between 1 and 2000), -- dollars
  status text not null default 'created' check (status in ('created', 'paid')),
  capture_id text,
  method text,
  created_at timestamptz not null default now()
);
alter table public.payments enable row level security;
drop policy if exists "see my payments" on public.payments;
create policy "see my payments" on public.payments for select using (user_id = auth.uid());
grant select on public.payments to authenticated;

-- Has anyone paid toward this group gift?
create or replace function public.pot_has_payments(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from chips where pot = p and paid_at is not null);
$$;
grant execute on function public.pot_has_payments(uuid) to authenticated;

-- Only the server can mark something paid, and paid things can't be changed in the app.
drop policy if exists "send gifts in my circles" on public.gifts;
create policy "send gifts in my circles" on public.gifts for insert with check (
  from_user = auth.uid() and paid_at is null and public.shares_circle(auth.uid(), to_user));

drop policy if exists "chip in" on public.chips;
drop policy if exists "change my chip-in" on public.chips;
drop policy if exists "take back my chip-in" on public.chips;
create policy "chip in" on public.chips for insert with check (
  user_id = auth.uid() and paid_at is null and public.can_chip(pot));
create policy "change my chip-in" on public.chips for update using (user_id = auth.uid() and paid_at is null)
  with check (user_id = auth.uid() and paid_at is null and public.can_chip(pot));
create policy "take back my chip-in" on public.chips for delete using (
  user_id = auth.uid() and paid_at is null and public.can_chip(pot));

drop policy if exists "cancel my group gift" on public.pots;
create policy "cancel my group gift" on public.pots for delete using (
  created_by = auth.uid() and gift is null and not public.pot_has_payments(id));

-- One-tap add-me links (also in supabase/friend-links.sql) -------------------
create table if not exists public.friend_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique default substr(md5(random()::text || clock_timestamp()::text), 1, 12)
);
alter table public.friend_links enable row level security; -- no direct access; use the functions below

-- Your link code (made the first time you ask).
create or replace function public.my_link()
returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into friend_links (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select code into c from friend_links where user_id = auth.uid();
  return c;
end $$;

-- Open someone's link: you're friends now. Returns their name.
create or replace function public.use_link(link text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); them uuid; nm text;
begin
  if me is null then raise exception 'not signed in'; end if;
  select user_id into them from friend_links where code = lower(trim(link));
  if them is null or them = me then return null; end if;
  insert into friendships (a, b, requested_by, status) values (least(me, them), greatest(me, them), them, 'accepted')
  on conflict (a, b) do update set status = 'accepted';
  select name into nm from profiles where id = them;
  return coalesce(nm, 'your friend');
end $$;

grant execute on function public.my_link(), public.use_link(text) to authenticated;

-- Server access (also in supabase/server-access.sql) ------------------------
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;

-- Profile photos (also in supabase/photos.sql) -----------------------------
alter table public.profiles add column if not exists avatar text;  -- public URL of the photo
alter table public.profiles drop constraint if exists profiles_avatar_check;
alter table public.profiles add constraint profiles_avatar_check check (avatar is null or (char_length(avatar) <= 500 and avatar like 'https://%'));

-- A storage folder for photos. Anyone with a photo's link can view it (like most apps);
-- each person can only add, change or delete photos in their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "see photos" on storage.objects;
drop policy if exists "add my photo" on storage.objects;
drop policy if exists "change my photo" on storage.objects;
drop policy if exists "delete my photo" on storage.objects;
create policy "see photos" on storage.objects for select using (bucket_id = 'avatars');
create policy "add my photo" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "change my photo" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete my photo" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Real brand gift cards (also in supabase/gift-cards.sql) ------------------
create table if not exists public.gift_cards (
  gift uuid primary key references public.gifts (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'ready', 'failed')),
  link text check (link is null or link ~ '^https://'),
  order_id text,
  reward_id text,
  error text,
  updated_at timestamptz not null default now()
);
alter table public.gift_cards enable row level security;

drop policy if exists "see my gift cards" on public.gift_cards;
create policy "see my gift cards" on public.gift_cards for select using (
  exists (select 1 from public.gifts g where g.id = gift and g.to_user = auth.uid()));
-- People can only read. Only the server (Supabase secret key) writes here.
revoke all on public.gift_cards from anon, authenticated;
grant select on public.gift_cards to authenticated;
grant select, insert, update, delete on public.gift_cards to service_role;

-- Live updates, so the card appears as soon as it's bought.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gift_cards') then
    alter publication supabase_realtime add table public.gift_cards;
  end if;
end $$;

-- Notifications and scheduled gifts (also in supabase/notifications.sql) -----
-- Scheduled gifts --------------------------------------------------------------
-- deliver_at: when the gift appears. Empty = right away. Until then only the sender sees it.
alter table public.gifts add column if not exists deliver_at timestamptz;
alter table public.gifts add column if not exists announced boolean not null default false;
update public.gifts set announced = true where not announced and deliver_at is null; -- gifts from before this file
alter table public.gifts drop constraint if exists gifts_deliver_at_check;
alter table public.gifts add constraint gifts_deliver_at_check
  check (deliver_at is null or deliver_at < created_at + interval '400 days');

drop policy if exists "see gifts in my circles" on public.gifts;
create policy "see gifts in my circles" on public.gifts for select using (
  from_user = auth.uid()
  or ((deliver_at is null or deliver_at <= now())
      and (public.shares_circle(auth.uid(), from_user) or public.shares_circle(auth.uid(), to_user))));

-- Change your mind about a scheduled gift, as long as it isn't paid or delivered yet.
drop policy if exists "cancel my scheduled gift" on public.gifts;
create policy "cancel my scheduled gift" on public.gifts for delete using (
  from_user = auth.uid() and paid_at is null and deliver_at is not null and deliver_at > now());

-- Notifications ----------------------------------------------------------------
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('gifted', 'got')),  -- gifted: someone in your circle got a gift; got: you got one
  gift uuid references public.gifts (id) on delete cascade,
  actor uuid,                 -- who gave
  subject uuid,               -- who got it
  actor_name text not null default '',
  subject_name text not null default '',
  is_group boolean not null default false,
  read_at timestamptz,
  pushed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user on public.notifications (user_id, created_at desc);
create index if not exists notifications_unpushed on public.notifications (pushed) where not pushed;
alter table public.notifications enable row level security;
drop policy if exists "see my notifications" on public.notifications;
create policy "see my notifications" on public.notifications for select using (user_id = auth.uid());
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant select, insert, update, delete on public.notifications to service_role;

create or replace function public.mark_notifications_read()
returns void language sql security definer set search_path = public as $$
  update notifications set read_at = now() where user_id = auth.uid() and read_at is null;
$$;
grant execute on function public.mark_notifications_read() to authenticated;

-- Tell the recipient, and everyone in the recipient's circles, that a gift arrived.
create or replace function public.announce_gift(g public.gifts)
returns void language plpgsql security definer set search_path = public as $$
declare sname text; rname text;
begin
  select name into sname from profiles where id = g.from_user;
  select name into rname from profiles where id = g.to_user;
  insert into notifications (user_id, kind, gift, actor, subject, actor_name, subject_name, is_group)
  select distinct m2.user_id, 'gifted', g.id, g.from_user, g.to_user, coalesce(sname, ''), coalesce(rname, ''), g.pot is not null
  from members m1 join members m2 on m2.circle_id = m1.circle_id
  where m1.user_id = g.to_user and m2.user_id <> g.to_user and m2.user_id <> g.from_user;
  insert into notifications (user_id, kind, gift, actor, subject, actor_name, subject_name, is_group)
  values (g.to_user, 'got', g.id, g.from_user, g.to_user, coalesce(sname, ''), coalesce(rname, ''), g.pot is not null);
end $$;
revoke all on function public.announce_gift(public.gifts) from public, anon, authenticated;

create or replace function public.gift_set_announced()
returns trigger language plpgsql as $$
begin
  new.announced := new.deliver_at is null or new.deliver_at <= now();
  return new;
end $$;
drop trigger if exists gift_set_announced on public.gifts;
create trigger gift_set_announced before insert on public.gifts for each row execute function public.gift_set_announced();

create or replace function public.gift_announce()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.announced then perform announce_gift(new); end if;
  return null;
end $$;
drop trigger if exists gift_announce on public.gifts;
create trigger gift_announce after insert on public.gifts for each row execute function public.gift_announce();

-- Run every morning by the server (api/push.js): deliver scheduled gifts that are due.
create or replace function public.deliver_due_gifts()
returns int language plpgsql security definer set search_path = public as $$
declare g gifts; n int := 0;
begin
  for g in update gifts set announced = true
           where not announced and deliver_at is not null and deliver_at <= now() returning * loop
    perform announce_gift(g); n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.deliver_due_gifts() from public, anon, authenticated;
grant execute on function public.deliver_due_gifts() to service_role;

-- Phone notifications: where to send them (one row per phone or browser).
create table if not exists public.push_subs (
  endpoint text primary key check (endpoint ~ '^https://'),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
drop policy if exists "my phones" on public.push_subs;
create policy "my phones" on public.push_subs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.push_subs to authenticated;
grant select, insert, update, delete on public.push_subs to service_role;

-- Live updates for the bell.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- Service fee on each payment (also in supabase/fees.sql) ----------------------
alter table public.payments add column if not exists fee_cents int not null default 0;
alter table public.payments drop constraint if exists payments_fee_cents_check;
alter table public.payments add constraint payments_fee_cents_check check (fee_cents between 0 and 100000);

-- What you've earned, by month (paste just these lines into the SQL Editor):
-- select date_trunc('month', created_at) as month, count(*) as payments, sum(fee_cents) / 100.0 as fees_dollars
-- from public.payments where status = 'paid' group by 1 order by 1 desc;

-- Group gift "added money" notifications (also in supabase/group-adds.sql) --------

alter table public.notifications add column if not exists pot uuid references public.pots (id) on delete cascade;
alter table public.notifications add column if not exists amount int;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('gifted', 'got', 'added'));

create or replace function public.chip_announce()
returns trigger language plpgsql security definer set search_path = public as $$
declare r pots; aname text; sname text; added int;
begin
  added := case when tg_op = 'UPDATE' then new.amount - old.amount else new.amount end;
  if added <= 0 then return null; end if;               -- lowering your amount tells nobody
  select * into r from pots where id = new.pot;
  if r.id is null or r.gift is not null then return null; end if;
  select name into aname from profiles where id = new.user_id;
  select name into sname from profiles where id = r.to_user;
  insert into notifications (user_id, kind, pot, actor, subject, actor_name, subject_name, amount, is_group)
  select x.u, 'added', r.id, new.user_id, r.to_user, coalesce(aname, ''), coalesce(sname, ''), added, true
  from (select r.created_by as u union select c.user_id from chips c where c.pot = r.id) x
  where x.u <> new.user_id and x.u <> r.to_user;
  return null;
end $$;
revoke all on function public.chip_announce() from public, anon, authenticated;
drop trigger if exists chip_announce on public.chips;
create trigger chip_announce after insert or update of amount on public.chips
  for each row execute function public.chip_announce();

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

-- "More than 5 locations is not a local business": how many locations each business website has.
-- Filled in by the server (api/_branches.js); nobody else can read or write it. Safe to run again.
create table if not exists public.chain_counts (
  domain text primary key,
  branches int not null,
  checked_at timestamptz not null default now()
);
alter table public.chain_counts enable row level security;
revoke all on public.chain_counts from anon, authenticated;
grant select, insert, update, delete on public.chain_counts to service_role;

-- Wevalla card: gift balances that only work at the shop they were given for.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Needs payments.sql (paid_at) and group-gifts.sql (pots, chips) to have been run first.

-- 1. One balance per gift, in cents. It goes down when the card is used at that shop.
create table if not exists public.balances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  gift uuid not null unique references public.gifts (id) on delete cascade,
  shop jsonb not null,                                 -- {name, address, place_id}
  amount_cents int not null check (amount_cents >= 0),
  remaining_cents int not null,
  merchant_ids text[] not null default '{}',           -- the shop's card-network ids, learned on first use
  available_at timestamptz not null default now(),     -- scheduled gifts open on the birthday
  created_at timestamptz not null default now()
);
create index if not exists balances_user on public.balances (user_id);

-- 2. Every tap of the card: approved or declined, and why.
create table if not exists public.card_auths (
  id text primary key,                                 -- Stripe authorization id (or sim_... for test purchases)
  user_id uuid not null references auth.users (id) on delete cascade,
  amount_cents int not null,
  held_cents int not null default 0,                   -- what is currently taken from balances
  approved boolean not null,
  reason text not null default '',
  merchant jsonb not null default '{}'::jsonb,         -- {name, city, postal_code, category_code, network_id}
  test boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists card_auths_user on public.card_auths (user_id, created_at desc);
create table if not exists public.card_auth_parts (
  auth text not null references public.card_auths (id) on delete cascade,
  balance uuid not null references public.balances (id) on delete cascade,
  cents int not null,
  n int not null,
  primary key (auth, balance)
);

-- 3. Each person's card (one per person). Written by the server only.
create table if not exists public.wallet_cards (
  user_id uuid primary key references auth.users (id) on delete cascade,
  cardholder text not null,
  card text not null unique,
  last4 text not null default '',
  status text not null default 'active',
  created_at timestamptz not null default now()
);

-- People see only their own balances, card and card activity. Only the server changes them.
alter table public.balances enable row level security;
alter table public.card_auths enable row level security;
alter table public.card_auth_parts enable row level security;
alter table public.wallet_cards enable row level security;
drop policy if exists "see my balances" on public.balances;
create policy "see my balances" on public.balances for select using (user_id = auth.uid());
drop policy if exists "see my card use" on public.card_auths;
create policy "see my card use" on public.card_auths for select using (user_id = auth.uid());
drop policy if exists "see my card" on public.wallet_cards;
create policy "see my card" on public.wallet_cards for select using (user_id = auth.uid());
revoke all on public.balances, public.card_auths, public.card_auth_parts, public.wallet_cards from anon, authenticated;
grant select on public.balances, public.card_auths, public.wallet_cards to authenticated;
grant select, insert, update, delete on public.balances, public.card_auths, public.card_auth_parts, public.wallet_cards to service_role;

-- 4. A gift becomes a balance once it is paid for (a group gift: what friends have paid in).
create or replace function public.gift_balance()
returns trigger language plpgsql security definer set search_path = public as $$
declare cents int;
begin
  if new.kind <> 'local' or new.spot is null or not (new.spot ? 'name') or new.spot ? 'product' then return null; end if;
  if new.pot is not null then
    select coalesce(sum(amount), 0) * 100 into cents from chips where pot = new.pot and paid_at is not null;
  elsif new.paid_at is not null then
    cents := new.amount * 100;
  else
    return null;
  end if;
  if cents <= 0 then return null; end if;
  insert into balances (user_id, gift, shop, amount_cents, remaining_cents, available_at)
  values (new.to_user, new.id, new.spot, cents, cents, coalesce(new.deliver_at, now()))
  on conflict (gift) do nothing;
  return null;
end $$;
revoke all on function public.gift_balance() from public, anon, authenticated;
drop trigger if exists gift_balance on public.gifts;
create trigger gift_balance after insert or update of paid_at on public.gifts
  for each row execute function public.gift_balance();

-- A friend pays their part after the group gift was sent: it is added to the balance.
create or replace function public.chip_balance()
returns trigger language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  if new.paid_at is null or old.paid_at is not null then return null; end if;
  select gift into g from pots where id = new.pot;
  if g is null then return null; end if;
  update balances set amount_cents = amount_cents + new.amount * 100, remaining_cents = remaining_cents + new.amount * 100 where gift = g;
  if not found then
    insert into balances (user_id, gift, shop, amount_cents, remaining_cents)
    select gf.to_user, gf.id, gf.spot, new.amount * 100, new.amount * 100 from gifts gf
    where gf.id = g and gf.kind = 'local' and gf.spot ? 'name' and not (gf.spot ? 'product')
    on conflict (gift) do nothing;
  end if;
  return null;
end $$;
revoke all on function public.chip_balance() from public, anon, authenticated;
drop trigger if exists chip_balance on public.chips;
create trigger chip_balance after update of paid_at on public.chips
  for each row execute function public.chip_balance();

-- Gifts already paid before this was set up get their balances now.
insert into balances (user_id, gift, shop, amount_cents, remaining_cents, available_at)
select g.to_user, g.id, g.spot, g.amount * 100, g.amount * 100, coalesce(g.deliver_at, g.created_at)
from gifts g
where g.kind = 'local' and g.spot ? 'name' and not (g.spot ? 'product') and g.pot is null and g.paid_at is not null and g.amount > 0
on conflict (gift) do nothing;
insert into balances (user_id, gift, shop, amount_cents, remaining_cents, available_at)
select g.to_user, g.id, g.spot, s.cents, s.cents, coalesce(g.deliver_at, g.created_at)
from gifts g join (select pot, sum(amount) * 100 as cents from chips where paid_at is not null group by pot) s on s.pot = g.pot
where g.kind = 'local' and g.spot ? 'name' and not (g.spot ? 'product') and s.cents > 0
on conflict (gift) do nothing;

-- 5. At the counter: take the money from the matching balances, all or nothing, oldest first.
--    The server works out which balances match the shop; this makes the take safe when two taps
--    happen at once, and answers the same way if the card network asks twice.
create or replace function public.card_hold(p_auth text, p_user uuid, p_amount int, p_balances uuid[],
  p_merchant jsonb, p_test boolean default false, p_reason text default '')
returns json language plpgsql security definer set search_path = public as $$
declare prev card_auths; b record; total int := 0; left_ int := p_amount; take int; k int := 0; nid text := p_merchant->>'network_id';
begin
  select * into prev from card_auths where id = p_auth;
  if found then return json_build_object('approved', prev.approved, 'reason', prev.reason, 'repeat', true); end if;
  if p_reason <> '' or p_amount <= 0 or coalesce(array_length(p_balances, 1), 0) = 0 then
    insert into card_auths (id, user_id, amount_cents, approved, reason, merchant, test)
    values (p_auth, p_user, greatest(p_amount, 0), false, coalesce(nullif(p_reason, ''), 'no_gift_here'), p_merchant, p_test);
    return json_build_object('approved', false, 'reason', coalesce(nullif(p_reason, ''), 'no_gift_here'));
  end if;
  for b in select id, remaining_cents from balances
           where id = any(p_balances) and user_id = p_user and remaining_cents > 0 and available_at <= now()
           order by created_at for update loop
    total := total + b.remaining_cents;
  end loop;
  if total < p_amount then
    insert into card_auths (id, user_id, amount_cents, approved, reason, merchant, test)
    values (p_auth, p_user, p_amount, false, 'not_enough', p_merchant || jsonb_build_object('available_cents', total), p_test);
    return json_build_object('approved', false, 'reason', 'not_enough', 'available_cents', total);
  end if;
  insert into card_auths (id, user_id, amount_cents, held_cents, approved, merchant, test)
  values (p_auth, p_user, p_amount, p_amount, true, p_merchant, p_test);
  for b in select id, remaining_cents from balances
           where id = any(p_balances) and user_id = p_user and remaining_cents > 0 and available_at <= now()
           order by created_at loop
    exit when left_ = 0;
    take := least(left_, b.remaining_cents); left_ := left_ - take; k := k + 1;
    update balances set remaining_cents = remaining_cents - take,
      merchant_ids = case when nid is null or nid = any(merchant_ids) then merchant_ids else merchant_ids || nid end
    where id = b.id;
    insert into card_auth_parts (auth, balance, cents, n) values (p_auth, b.id, take, k);
  end loop;
  return json_build_object('approved', true, 'reason', '', 'held_cents', p_amount);
end $$;

-- Money back to the balances: a canceled purchase, a smaller final charge, or a refund. Newest part first.
create or replace function public.card_release(p_auth text, p_cents int)
returns int language plpgsql security definer set search_path = public as $$
declare p record; left_ int := p_cents; give int; done int := 0;
begin
  perform 1 from card_auths where id = p_auth for update;
  for p in select * from card_auth_parts where auth = p_auth order by n desc loop
    exit when left_ <= 0;
    give := least(left_, p.cents);
    if give <= 0 then continue; end if;
    update balances set remaining_cents = remaining_cents + give where id = p.balance;
    update card_auth_parts set cents = cents - give where auth = p_auth and balance = p.balance;
    left_ := left_ - give; done := done + give;
  end loop;
  update card_auths set held_cents = held_cents - done where id = p_auth;
  return done;
end $$;

-- The shop charged more than it asked for (a tip): take the extra from the same balances.
create or replace function public.card_extra(p_auth text, p_cents int)
returns int language plpgsql security definer set search_path = public as $$
declare p record; left_ int := p_cents; take int; r int;
begin
  perform 1 from card_auths where id = p_auth for update;
  for p in select * from card_auth_parts where auth = p_auth order by n loop
    exit when left_ <= 0;
    select remaining_cents into r from balances where id = p.balance for update;
    take := least(left_, greatest(r, 0));
    if take > 0 then
      update balances set remaining_cents = remaining_cents - take where id = p.balance;
      update card_auth_parts set cents = cents + take where auth = p_auth and balance = p.balance;
      left_ := left_ - take;
    end if;
  end loop;
  update card_auths set held_cents = held_cents + (p_cents - left_) where id = p_auth;
  return p_cents - left_;   -- anything not covered is paid by Wevalla
end $$;
revoke all on function public.card_hold(text, uuid, int, uuid[], jsonb, boolean, text) from public, anon, authenticated;
revoke all on function public.card_release(text, int) from public, anon, authenticated;
revoke all on function public.card_extra(text, int) from public, anon, authenticated;
grant execute on function public.card_hold(text, uuid, int, uuid[], jsonb, boolean, text) to service_role;
grant execute on function public.card_release(text, int) to service_role;
grant execute on function public.card_extra(text, int) to service_role;

-- "Invite friends" on a group gift: anyone in it can invite their own friends to add money,
-- even friends who don't know the birthday person. Invited friends get a notification.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Needs group-gifts.sql, friends.sql and group-adds.sql to have been run first.

create table if not exists public.pot_invites (
  pot uuid not null references public.pots (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  invited_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (pot, user_id)
);
alter table public.pot_invites enable row level security;
revoke all on public.pot_invites from anon, authenticated;
grant select on public.pot_invites to authenticated;

-- Invited people can see the group gift and add money, like the birthday person's own friends.
create or replace function public.can_see_pot(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from pots where id = p and (
    (to_user <> auth.uid() and (shares_circle(auth.uid(), to_user)
      or exists (select 1 from pot_invites i where i.pot = p and i.user_id = auth.uid()))) or
    (to_user = auth.uid() and gift is not null)));
$$;
create or replace function public.can_chip(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from pots where id = p and gift is null and to_user <> auth.uid()
    and (shares_circle(auth.uid(), to_user)
      or exists (select 1 from pot_invites i where i.pot = p and i.user_id = auth.uid())));
$$;

drop policy if exists "see invites" on public.pot_invites;
create policy "see invites" on public.pot_invites for select using (public.can_see_pot(pot));

-- Invited people see the names of the birthday person and whoever started or added money.
create or replace function public.in_my_pot(person uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from pot_invites i join pots p on p.id = i.pot
    where i.user_id = auth.uid() and (p.to_user = person or p.created_by = person
      or exists (select 1 from chips c where c.pot = p.id and c.user_id = person)));
$$;
revoke all on function public.in_my_pot(uuid) from public, anon;
grant execute on function public.in_my_pot(uuid) to authenticated;
drop policy if exists "see group gift people" on public.profiles;
create policy "see group gift people" on public.profiles for select using (public.in_my_pot(id));

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('gifted', 'got', 'added', 'invited'));

-- Invite people: only your own friends or people in your circles, never the birthday person.
create or replace function public.invite_to_pot(p uuid, people uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare r pots; me uuid := auth.uid(); aname text; sname text; n int;
begin
  select * into r from pots where id = p and gift is null;
  if r.id is null then raise exception 'this group gift is closed'; end if;
  if r.created_by <> me and not public.can_chip(p) then raise exception 'not your group gift'; end if;
  if coalesce(array_length(people, 1), 0) > 50 then raise exception 'too many at once'; end if;
  select name into aname from profiles where id = me;
  select name into sname from profiles where id = r.to_user;
  with picked as (
    select distinct u from unnest(people) u
    where u <> me and u <> r.to_user
      and (exists (select 1 from friendships f where f.status = 'accepted' and f.a = least(me, u) and f.b = greatest(me, u))
        or exists (select 1 from members m1 join members m2 on m1.circle_id = m2.circle_id where m1.user_id = me and m2.user_id = u))
  ), added as (
    insert into pot_invites (pot, user_id, invited_by) select p, u, me from picked
    on conflict do nothing returning user_id
  ), told as (
    insert into notifications (user_id, kind, pot, actor, subject, actor_name, subject_name, is_group)
    select user_id, 'invited', p, me, r.to_user, coalesce(aname, ''), coalesce(sname, ''), true from added
    returning 1
  )
  select count(*) into n from told;
  return n;
end $$;
revoke all on function public.invite_to_pot(uuid, uuid[]) from public, anon;
grant execute on function public.invite_to_pot(uuid, uuid[]) to authenticated;

-- Birthdays can't be changed once saved (after a 24-hour window to fix a typo),
-- so nobody can move their birthday around to get more gifts.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.

alter table public.profiles add column if not exists birthday_set_at timestamptz;
-- Everyone who already has a birthday is locked from now on.
update public.profiles set birthday_set_at = now() - interval '2 days' where birthday is not null and birthday_set_at is null;

create or replace function public.birthday_lock()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.birthday_set_at := case when new.birthday is null then null else now() end;
    return new;
  end if;
  -- The server (support fixes) can still change it.
  if current_user in ('postgres', 'service_role', 'supabase_admin') then
    if new.birthday is distinct from old.birthday then new.birthday_set_at := now() - interval '2 days'; end if;
    return new;
  end if;
  if new.birthday is distinct from old.birthday and old.birthday is not null
     and old.birthday_set_at is not null and old.birthday_set_at < now() - interval '24 hours' then
    raise exception 'Your birthday is locked and can''t be changed.' using errcode = 'P0001', hint = 'birthday_locked';
  end if;
  new.birthday_set_at := case when old.birthday is null and new.birthday is not null then now() else old.birthday_set_at end;
  return new;
end $$;
drop trigger if exists birthday_lock on public.profiles;
create trigger birthday_lock before insert or update on public.profiles
  for each row execute function public.birthday_lock();

-- Every gift gets its own Wevalla card: a tap on a gift's card can only use that one gift.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Needs wallet.sql to have been run first.

-- Each gift's own card (written by the server only).
alter table public.balances add column if not exists card text unique;
alter table public.balances add column if not exists card_last4 text not null default '';
alter table public.balances add column if not exists card_status text not null default '';

-- wallet_cards now just remembers who you are to the card company (set up once per person).
alter table public.wallet_cards alter column card drop not null;

-- Which gift each tap was for, so every gift shows its own activity.
alter table public.card_auths add column if not exists balance uuid references public.balances (id) on delete set null;
create index if not exists card_auths_balance on public.card_auths (balance);

-- Group gifts: open to everyone, or invite only.
--   friends: all of the birthday person's friends and circle mates can see it and add money (as before),
--            plus anyone invited.
--   invited: only the person who started it, people they invite, and anyone who already added money.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Needs group-gifts.sql and pot-invites.sql to have been run first.

alter table public.pots add column if not exists open_to text not null default 'friends';
alter table public.pots drop constraint if exists pots_open_to_check;
alter table public.pots add constraint pots_open_to_check check (open_to in ('friends', 'invited'));

create or replace function public.can_see_pot(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from pots where id = p and (
    (to_user <> auth.uid() and (
      created_by = auth.uid()
      or exists (select 1 from pot_invites i where i.pot = p and i.user_id = auth.uid())
      or exists (select 1 from chips c where c.pot = p and c.user_id = auth.uid())
      or (open_to = 'friends' and shares_circle(auth.uid(), to_user)))) or
    (to_user = auth.uid() and gift is not null)));
$$;
create or replace function public.can_chip(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from pots where id = p and gift is null and to_user <> auth.uid() and (
    created_by = auth.uid()
    or exists (select 1 from pot_invites i where i.pot = p and i.user_id = auth.uid())
    or exists (select 1 from chips c where c.pot = p and c.user_id = auth.uid())
    or (open_to = 'friends' and shares_circle(auth.uid(), to_user))));
$$;

-- The person who started it can switch it while it's still open.
create or replace function public.set_pot_open(p uuid, mode text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if mode not in ('friends', 'invited') then raise exception 'bad choice'; end if;
  update pots set open_to = mode where id = p and created_by = auth.uid() and gift is null;
  if not found then raise exception 'not your group gift, or already sent'; end if;
end $$;
revoke all on function public.set_pot_open(uuid, text) from public, anon;
grant execute on function public.set_pot_open(uuid, text) to authenticated;

-- Invite friends to a circle from the app (no code needed). They get a notification and choose
-- Join or No thanks: joining shares their birthday with everyone in the circle, so they say yes first.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Needs friends.sql, notifications.sql and pot-invites.sql to have been run first.

create table if not exists public.circle_invites (
  circle uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  invited_by uuid not null references auth.users (id) on delete cascade,
  circle_name text not null default '',
  inviter_name text not null default '',
  created_at timestamptz not null default now(),
  primary key (circle, user_id)
);
alter table public.circle_invites enable row level security;
revoke all on public.circle_invites from anon, authenticated;
grant select on public.circle_invites to authenticated;
drop policy if exists "see circle invites" on public.circle_invites;
create policy "see circle invites" on public.circle_invites for select using (user_id = auth.uid() or public.is_member(circle));

alter table public.notifications add column if not exists circle uuid references public.circles (id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('gifted', 'got', 'added', 'invited', 'circle'));

-- Invite your own friends to a circle you're in. People already in it are skipped.
create or replace function public.invite_to_circle(c uuid, people uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); cname text; aname text; n int;
begin
  if not exists (select 1 from members where circle_id = c and user_id = me) then raise exception 'not your circle'; end if;
  if coalesce(array_length(people, 1), 0) > 50 then raise exception 'too many at once'; end if;
  select name into cname from circles where id = c;
  select name into aname from profiles where id = me;
  with picked as (
    select distinct u from unnest(people) u
    where u <> me
      and exists (select 1 from friendships f where f.status = 'accepted' and f.a = least(me, u) and f.b = greatest(me, u))
      and not exists (select 1 from members m where m.circle_id = c and m.user_id = u)
  ), added as (
    insert into circle_invites (circle, user_id, invited_by, circle_name, inviter_name)
    select c, u, me, coalesce(cname, ''), coalesce(aname, '') from picked
    on conflict do nothing returning user_id
  ), told as (
    insert into notifications (user_id, kind, circle, actor, actor_name, subject_name)
    select user_id, 'circle', c, me, coalesce(aname, ''), coalesce(cname, '') from added
    returning 1
  )
  select count(*) into n from told;
  return n;
end $$;

-- Say yes (join) or no to an invite.
create or replace function public.answer_circle_invite(c uuid, yes boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  delete from circle_invites where circle = c and user_id = me;
  if not found then return false; end if;
  if yes then insert into members (circle_id, user_id) values (c, me) on conflict do nothing; end if;
  return true;
end $$;
revoke all on function public.invite_to_circle(uuid, uuid[]) from public, anon;
revoke all on function public.answer_circle_invite(uuid, boolean) from public, anon;
grant execute on function public.invite_to_circle(uuid, uuid[]) to authenticated;
grant execute on function public.answer_circle_invite(uuid, boolean) to authenticated;

-- Circle chat, group photo and group name (also in supabase/circle-chat.sql) ------

alter table public.circles add column if not exists photo text;

-- Rename a circle or change its photo. Members only. Pass null as the photo to remove it.
create or replace function public.update_circle(c uuid, new_name text, new_photo text)
returns void language plpgsql security definer set search_path = public as $$
declare n text := trim(coalesce(new_name, ''));
begin
  if not exists (select 1 from members where circle_id = c and user_id = auth.uid()) then raise exception 'not your circle'; end if;
  if char_length(n) not between 1 and 32 then raise exception 'name must be 1 to 32 characters'; end if;
  if new_photo is not null and new_photo !~ '^https://[^/\s]+/storage/v1/object/public/avatars/[A-Za-z0-9/._-]+$' then raise exception 'bad photo'; end if;
  update circles set name = n, photo = new_photo where id = c;
end $$;
revoke all on function public.update_circle(uuid, text, text) from public, anon;
grant execute on function public.update_circle(uuid, text, text) to authenticated;

create table if not exists public.circle_messages (
  id bigint generated always as identity primary key,
  circle uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  body text not null check (char_length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists circle_messages_circle on public.circle_messages (circle, id desc);
alter table public.circle_messages enable row level security;
revoke all on public.circle_messages from anon, authenticated;
grant select, insert, delete on public.circle_messages to authenticated;
drop policy if exists "read my circle chats" on public.circle_messages;
drop policy if exists "post in my circle chats" on public.circle_messages;
drop policy if exists "delete my messages" on public.circle_messages;
create policy "read my circle chats" on public.circle_messages for select using (public.is_member(circle));
create policy "post in my circle chats" on public.circle_messages for insert with check (user_id = auth.uid() and public.is_member(circle));
create policy "delete my messages" on public.circle_messages for delete using (user_id = auth.uid());

-- New messages and name/photo changes show up live.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'circle_messages') then
    alter publication supabase_realtime add table public.circle_messages;
  end if;
end $$;

-- Chat notifications and mute (also in supabase/chat-notes.sql) ----------------

alter table public.notifications add column if not exists preview text not null default '';
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('gifted', 'got', 'added', 'invited', 'circle', 'chat'));
alter table public.members add column if not exists muted boolean not null default false;

create or replace function public.chat_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare aname text; cname text;
begin
  select name into aname from profiles where id = new.user_id;
  select name into cname from circles where id = new.circle;
  insert into notifications (user_id, kind, actor, actor_name, subject_name, circle, preview)
  select m.user_id, 'chat', new.user_id, coalesce(aname, ''), coalesce(cname, ''), new.circle, left(new.body, 120)
  from members m
  where m.circle_id = new.circle and m.user_id <> new.user_id and not m.muted
    and not exists (select 1 from notifications n where n.user_id = m.user_id and n.kind = 'chat' and n.circle = new.circle and n.created_at > now() - interval '5 minutes')
    and not exists (select 1 from circle_messages x where x.circle = new.circle and x.user_id = m.user_id and x.id <> new.id and x.created_at > now() - interval '5 minutes');
  return new;
end $$;
drop trigger if exists chat_notify on public.circle_messages;
create trigger chat_notify after insert on public.circle_messages for each row execute function public.chat_notify();
revoke all on function public.chat_notify() from public, anon, authenticated;

-- Mute or unmute a circle's chat, just for you.
create or replace function public.mute_circle(c uuid, mute boolean)
returns void language sql security definer set search_path = public as $$
  update members set muted = coalesce(mute, false) where circle_id = c and user_id = auth.uid();
$$;
revoke all on function public.mute_circle(uuid, boolean) from public, anon;
grant execute on function public.mute_circle(uuid, boolean) to authenticated;

-- Opening a circle's chat marks its chat notifications as read.
create or replace function public.read_circle_notes(c uuid)
returns void language sql security definer set search_path = public as $$
  update notifications set read_at = now() where user_id = auth.uid() and kind = 'chat' and circle = c and read_at is null;
$$;
revoke all on function public.read_circle_notes(uuid) from public, anon;
grant execute on function public.read_circle_notes(uuid) to authenticated;
