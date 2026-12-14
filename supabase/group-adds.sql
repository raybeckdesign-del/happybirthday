-- "Ray added $20 to Jacqui's birthday gift": when someone adds money to a group gift,
-- tell the person who started it and everyone who already added money.
-- Never the birthday person: the group gift stays a surprise until it is sent.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Needs supabase/notifications.sql to have been run first.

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
