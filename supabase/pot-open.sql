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
