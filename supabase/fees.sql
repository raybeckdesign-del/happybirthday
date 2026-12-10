-- Service fee on each payment (10% with a $1.50 minimum by default; see api/_fee.js).
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
alter table public.payments add column if not exists fee_cents int not null default 0;
alter table public.payments drop constraint if exists payments_fee_cents_check;
alter table public.payments add constraint payments_fee_cents_check check (fee_cents between 0 and 100000);

-- What you've earned, by month (paste just these lines into the SQL Editor):
-- select date_trunc('month', created_at) as month, count(*) as payments, sum(fee_cents) / 100.0 as fees_dollars
-- from public.payments where status = 'paid' group by 1 order by 1 desc;
