-- Add-me links that make you friends in one tap.
-- Each person has a private link code; whoever opens your link becomes your friend
-- right away (you chose to share it). Usernames alone still only send a request.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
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
