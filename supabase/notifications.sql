-- Notifications ("Sam just gifted Dave") and scheduled gifts (arrive on their birthday).
-- Run once in Supabase: SQL Editor -> New query -> paste all of this -> Run.
-- Needs payments.sql to have been run first. Safe to run again.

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
