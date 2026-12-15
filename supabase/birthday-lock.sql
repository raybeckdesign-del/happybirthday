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
