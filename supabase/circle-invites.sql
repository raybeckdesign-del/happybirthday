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
