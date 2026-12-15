-- Phone notifications for circle chat: "💬 Jess in Beach Crew: who's bringing cake?"
-- So a busy chat doesn't keep buzzing, each person gets at most one every 5 minutes per circle, and
-- none while they're chatting there themselves. Anyone can mute a circle's chat for themselves.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Needs circle-chat.sql and circle-invites.sql to have been run first.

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
