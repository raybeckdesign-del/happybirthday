-- DAYLOCALE card: gift balances that only work at the shop they were given for.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
-- Needs payments.sql (paid_at) and group-gifts.sql (pots, chips) to have been run first.

-- 1. One balance per gift, in cents. It goes down when the card is used at that shop.
create table if not exists public.balances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  gift uuid not null unique references public.gifts (id) on delete cascade,
  shop jsonb not null,                                 -- {name, address, place_id}
  amount_cents int not null check (amount_cents >= 0),
  remaining_cents int not null,
  merchant_ids text[] not null default '{}',           -- the shop's card-network ids, learned on first use
  available_at timestamptz not null default now(),     -- scheduled gifts open on the birthday
  created_at timestamptz not null default now()
);
create index if not exists balances_user on public.balances (user_id);

-- 2. Every tap of the card: approved or declined, and why.
create table if not exists public.card_auths (
  id text primary key,                                 -- Stripe authorization id (or sim_... for test purchases)
  user_id uuid not null references auth.users (id) on delete cascade,
  amount_cents int not null,
  held_cents int not null default 0,                   -- what is currently taken from balances
  approved boolean not null,
  reason text not null default '',
  merchant jsonb not null default '{}'::jsonb,         -- {name, city, postal_code, category_code, network_id}
  test boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists card_auths_user on public.card_auths (user_id, created_at desc);
create table if not exists public.card_auth_parts (
  auth text not null references public.card_auths (id) on delete cascade,
  balance uuid not null references public.balances (id) on delete cascade,
  cents int not null,
  n int not null,
  primary key (auth, balance)
);

-- 3. Each person's card (one per person). Written by the server only.
create table if not exists public.wallet_cards (
  user_id uuid primary key references auth.users (id) on delete cascade,
  cardholder text not null,
  card text not null unique,
  last4 text not null default '',
  status text not null default 'active',
  created_at timestamptz not null default now()
);

-- People see only their own balances, card and card activity. Only the server changes them.
alter table public.balances enable row level security;
alter table public.card_auths enable row level security;
alter table public.card_auth_parts enable row level security;
alter table public.wallet_cards enable row level security;
drop policy if exists "see my balances" on public.balances;
create policy "see my balances" on public.balances for select using (user_id = auth.uid());
drop policy if exists "see my card use" on public.card_auths;
create policy "see my card use" on public.card_auths for select using (user_id = auth.uid());
drop policy if exists "see my card" on public.wallet_cards;
create policy "see my card" on public.wallet_cards for select using (user_id = auth.uid());
revoke all on public.balances, public.card_auths, public.card_auth_parts, public.wallet_cards from anon, authenticated;
grant select on public.balances, public.card_auths, public.wallet_cards to authenticated;
grant select, insert, update, delete on public.balances, public.card_auths, public.card_auth_parts, public.wallet_cards to service_role;

-- 4. A gift becomes a balance once it is paid for (a group gift: what friends have paid in).
create or replace function public.gift_balance()
returns trigger language plpgsql security definer set search_path = public as $$
declare cents int;
begin
  if new.kind <> 'local' or new.spot is null or not (new.spot ? 'name') or new.spot ? 'product' then return null; end if;
  if new.pot is not null then
    select coalesce(sum(amount), 0) * 100 into cents from chips where pot = new.pot and paid_at is not null;
  elsif new.paid_at is not null then
    cents := new.amount * 100;
  else
    return null;
  end if;
  if cents <= 0 then return null; end if;
  insert into balances (user_id, gift, shop, amount_cents, remaining_cents, available_at)
  values (new.to_user, new.id, new.spot, cents, cents, coalesce(new.deliver_at, now()))
  on conflict (gift) do nothing;
  return null;
end $$;
revoke all on function public.gift_balance() from public, anon, authenticated;
drop trigger if exists gift_balance on public.gifts;
create trigger gift_balance after insert or update of paid_at on public.gifts
  for each row execute function public.gift_balance();

-- A friend pays their part after the group gift was sent: it is added to the balance.
create or replace function public.chip_balance()
returns trigger language plpgsql security definer set search_path = public as $$
declare g uuid;
begin
  if new.paid_at is null or old.paid_at is not null then return null; end if;
  select gift into g from pots where id = new.pot;
  if g is null then return null; end if;
  update balances set amount_cents = amount_cents + new.amount * 100, remaining_cents = remaining_cents + new.amount * 100 where gift = g;
  if not found then
    insert into balances (user_id, gift, shop, amount_cents, remaining_cents)
    select gf.to_user, gf.id, gf.spot, new.amount * 100, new.amount * 100 from gifts gf
    where gf.id = g and gf.kind = 'local' and gf.spot ? 'name' and not (gf.spot ? 'product')
    on conflict (gift) do nothing;
  end if;
  return null;
end $$;
revoke all on function public.chip_balance() from public, anon, authenticated;
drop trigger if exists chip_balance on public.chips;
create trigger chip_balance after update of paid_at on public.chips
  for each row execute function public.chip_balance();

-- Gifts already paid before this was set up get their balances now.
insert into balances (user_id, gift, shop, amount_cents, remaining_cents, available_at)
select g.to_user, g.id, g.spot, g.amount * 100, g.amount * 100, coalesce(g.deliver_at, g.created_at)
from gifts g
where g.kind = 'local' and g.spot ? 'name' and not (g.spot ? 'product') and g.pot is null and g.paid_at is not null and g.amount > 0
on conflict (gift) do nothing;
insert into balances (user_id, gift, shop, amount_cents, remaining_cents, available_at)
select g.to_user, g.id, g.spot, s.cents, s.cents, coalesce(g.deliver_at, g.created_at)
from gifts g join (select pot, sum(amount) * 100 as cents from chips where paid_at is not null group by pot) s on s.pot = g.pot
where g.kind = 'local' and g.spot ? 'name' and not (g.spot ? 'product') and s.cents > 0
on conflict (gift) do nothing;

-- 5. At the counter: take the money from the matching balances, all or nothing, oldest first.
--    The server works out which balances match the shop; this makes the take safe when two taps
--    happen at once, and answers the same way if the card network asks twice.
create or replace function public.card_hold(p_auth text, p_user uuid, p_amount int, p_balances uuid[],
  p_merchant jsonb, p_test boolean default false, p_reason text default '')
returns json language plpgsql security definer set search_path = public as $$
declare prev card_auths; b record; total int := 0; left_ int := p_amount; take int; k int := 0; nid text := p_merchant->>'network_id';
begin
  select * into prev from card_auths where id = p_auth;
  if found then return json_build_object('approved', prev.approved, 'reason', prev.reason, 'repeat', true); end if;
  if p_reason <> '' or p_amount <= 0 or coalesce(array_length(p_balances, 1), 0) = 0 then
    insert into card_auths (id, user_id, amount_cents, approved, reason, merchant, test)
    values (p_auth, p_user, greatest(p_amount, 0), false, coalesce(nullif(p_reason, ''), 'no_gift_here'), p_merchant, p_test);
    return json_build_object('approved', false, 'reason', coalesce(nullif(p_reason, ''), 'no_gift_here'));
  end if;
  for b in select id, remaining_cents from balances
           where id = any(p_balances) and user_id = p_user and remaining_cents > 0 and available_at <= now()
           order by created_at for update loop
    total := total + b.remaining_cents;
  end loop;
  if total < p_amount then
    insert into card_auths (id, user_id, amount_cents, approved, reason, merchant, test)
    values (p_auth, p_user, p_amount, false, 'not_enough', p_merchant || jsonb_build_object('available_cents', total), p_test);
    return json_build_object('approved', false, 'reason', 'not_enough', 'available_cents', total);
  end if;
  insert into card_auths (id, user_id, amount_cents, held_cents, approved, merchant, test)
  values (p_auth, p_user, p_amount, p_amount, true, p_merchant, p_test);
  for b in select id, remaining_cents from balances
           where id = any(p_balances) and user_id = p_user and remaining_cents > 0 and available_at <= now()
           order by created_at loop
    exit when left_ = 0;
    take := least(left_, b.remaining_cents); left_ := left_ - take; k := k + 1;
    update balances set remaining_cents = remaining_cents - take,
      merchant_ids = case when nid is null or nid = any(merchant_ids) then merchant_ids else merchant_ids || nid end
    where id = b.id;
    insert into card_auth_parts (auth, balance, cents, n) values (p_auth, b.id, take, k);
  end loop;
  return json_build_object('approved', true, 'reason', '', 'held_cents', p_amount);
end $$;

-- Money back to the balances: a canceled purchase, a smaller final charge, or a refund. Newest part first.
create or replace function public.card_release(p_auth text, p_cents int)
returns int language plpgsql security definer set search_path = public as $$
declare p record; left_ int := p_cents; give int; done int := 0;
begin
  perform 1 from card_auths where id = p_auth for update;
  for p in select * from card_auth_parts where auth = p_auth order by n desc loop
    exit when left_ <= 0;
    give := least(left_, p.cents);
    if give <= 0 then continue; end if;
    update balances set remaining_cents = remaining_cents + give where id = p.balance;
    update card_auth_parts set cents = cents - give where auth = p_auth and balance = p.balance;
    left_ := left_ - give; done := done + give;
  end loop;
  update card_auths set held_cents = held_cents - done where id = p_auth;
  return done;
end $$;

-- The shop charged more than it asked for (a tip): take the extra from the same balances.
create or replace function public.card_extra(p_auth text, p_cents int)
returns int language plpgsql security definer set search_path = public as $$
declare p record; left_ int := p_cents; take int; r int;
begin
  perform 1 from card_auths where id = p_auth for update;
  for p in select * from card_auth_parts where auth = p_auth order by n loop
    exit when left_ <= 0;
    select remaining_cents into r from balances where id = p.balance for update;
    take := least(left_, greatest(r, 0));
    if take > 0 then
      update balances set remaining_cents = remaining_cents - take where id = p.balance;
      update card_auth_parts set cents = cents + take where auth = p_auth and balance = p.balance;
      left_ := left_ - take;
    end if;
  end loop;
  update card_auths set held_cents = held_cents + (p_cents - left_) where id = p_auth;
  return p_cents - left_;   -- anything not covered is paid by DAYLOCALE
end $$;
revoke all on function public.card_hold(text, uuid, int, uuid[], jsonb, boolean, text) from public, anon, authenticated;
revoke all on function public.card_release(text, int) from public, anon, authenticated;
revoke all on function public.card_extra(text, int) from public, anon, authenticated;
grant execute on function public.card_hold(text, uuid, int, uuid[], jsonb, boolean, text) to service_role;
grant execute on function public.card_release(text, int) to service_role;
grant execute on function public.card_extra(text, int) to service_role;
