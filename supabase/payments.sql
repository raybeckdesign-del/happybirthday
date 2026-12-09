-- Paying for gifts and chip-ins with Venmo or PayPal.
-- Run once in Supabase: SQL Editor -> New query -> paste all of this -> Run.
-- Needs group-gifts.sql to have been run first. Safe to run again.

alter table public.gifts add column if not exists paid_at timestamptz;
alter table public.chips add column if not exists paid_at timestamptz;

-- One row per PayPal/Venmo order. Only the server (api/pay.js) writes here.
create table if not exists public.payments (
  id text primary key,                                   -- PayPal order id
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('gift', 'chip')),
  ref uuid not null,                                     -- the gift id, or the group gift (pot) id
  amount int not null check (amount between 1 and 2000), -- dollars
  status text not null default 'created' check (status in ('created', 'paid')),
  capture_id text,
  method text,
  created_at timestamptz not null default now()
);
alter table public.payments enable row level security;
drop policy if exists "see my payments" on public.payments;
create policy "see my payments" on public.payments for select using (user_id = auth.uid());
grant select on public.payments to authenticated;

-- Has anyone paid toward this group gift?
create or replace function public.pot_has_payments(p uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from chips where pot = p and paid_at is not null);
$$;
grant execute on function public.pot_has_payments(uuid) to authenticated;

-- Only the server can mark something paid, and paid things can't be changed in the app.
drop policy if exists "send gifts in my circles" on public.gifts;
create policy "send gifts in my circles" on public.gifts for insert with check (
  from_user = auth.uid() and paid_at is null and public.shares_circle(auth.uid(), to_user));

drop policy if exists "chip in" on public.chips;
drop policy if exists "change my chip-in" on public.chips;
drop policy if exists "take back my chip-in" on public.chips;
create policy "chip in" on public.chips for insert with check (
  user_id = auth.uid() and paid_at is null and public.can_chip(pot));
create policy "change my chip-in" on public.chips for update using (user_id = auth.uid() and paid_at is null)
  with check (user_id = auth.uid() and paid_at is null and public.can_chip(pot));
create policy "take back my chip-in" on public.chips for delete using (
  user_id = auth.uid() and paid_at is null and public.can_chip(pot));

drop policy if exists "cancel my group gift" on public.pots;
create policy "cancel my group gift" on public.pots for delete using (
  created_by = auth.uid() and gift is null and not public.pot_has_payments(id));
