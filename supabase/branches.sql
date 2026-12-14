-- "More than 5 locations is not a local business": how many locations each business website has.
-- Filled in by the server (api/_branches.js); nobody else can read or write it. Safe to run again.
create table if not exists public.chain_counts (
  domain text primary key,
  branches int not null,
  checked_at timestamptz not null default now()
);
alter table public.chain_counts enable row level security;
revoke all on public.chain_counts from anon, authenticated;
grant select, insert, update, delete on public.chain_counts to service_role;
