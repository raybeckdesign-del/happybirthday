-- Every gift gets its own Wevalla card: a tap on a gift's card can only use that one gift.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Needs wallet.sql to have been run first.

-- Each gift's own card (written by the server only).
alter table public.balances add column if not exists card text unique;
alter table public.balances add column if not exists card_last4 text not null default '';
alter table public.balances add column if not exists card_status text not null default '';

-- wallet_cards now just remembers who you are to the card company (set up once per person).
alter table public.wallet_cards alter column card drop not null;

-- Which gift each tap was for, so every gift shows its own activity.
alter table public.card_auths add column if not exists balance uuid references public.balances (id) on delete set null;
create index if not exists card_auths_balance on public.card_auths (balance);
