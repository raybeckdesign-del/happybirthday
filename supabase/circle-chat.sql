-- Circle chat, group photo and group name: like a group text.
-- Anyone in a circle can rename it, change its photo and post in its chat.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Needs photos.sql to have been run first (group photos use the same photo storage).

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
