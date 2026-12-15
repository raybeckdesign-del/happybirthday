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
