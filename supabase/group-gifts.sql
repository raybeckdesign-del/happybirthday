-- Group gifts and "My gifts" wallet codes.
-- Run once in Supabase: SQL Editor -> New query -> paste all of this -> Run.
-- Safe to run again.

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
