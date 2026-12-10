-- Real brand gift cards (Tremendous). When a brand gift is paid, the server buys the card
-- and saves its redeem link here. Only the person who received the gift can read the link.
-- Run once in Supabase: SQL Editor -> New query -> paste all of this -> Run.
-- Needs payments.sql to have been run first. Safe to run again.

create table if not exists public.gift_cards (
  gift uuid primary key references public.gifts (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'ready', 'failed')),
  link text check (link is null or link ~ '^https://'),
  order_id text,
  reward_id text,
  error text,
  updated_at timestamptz not null default now()
);
alter table public.gift_cards enable row level security;

drop policy if exists "see my gift cards" on public.gift_cards;
create policy "see my gift cards" on public.gift_cards for select using (
  exists (select 1 from public.gifts g where g.id = gift and g.to_user = auth.uid()));
-- People can only read. Only the server (Supabase secret key) writes here.
revoke all on public.gift_cards from anon, authenticated;
grant select on public.gift_cards to authenticated;
grant select, insert, update, delete on public.gift_cards to service_role;

-- Live updates, so the card appears as soon as it's bought.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'gift_cards') then
    alter publication supabase_realtime add table public.gift_cards;
  end if;
end $$;
