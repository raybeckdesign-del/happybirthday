// The Wevalla card's rules: a gift balance only pays at the shop it was given for.
// decide() looks at what the card network says about a purchase (shop name, city, zip, kind of
// business, in person or online) and the person's balances, and picks the balances to use.
// The database (card_hold in supabase/wallet.sql) then takes the money, all or nothing.
import { knownChain } from './_chains.js';

// Cash, money transfers, gambling, gift cards and other "basically cash" business codes: never.
const CASH = new Set(['4829', '6010', '6011', '6012', '6050', '6051', '6211', '6536', '6537', '6538', '6540', '7800', '7801', '7802', '7995']);
// How payment companies prefix a shop's name on card statements: "SQ *GLIDE SURF", "TST* ROOK COFFEE".
const PREFIX = /^\s*(sq|tst|sp|pp|paypal|clv|toast|sumup|ckc|fs|in|gglpay|py|ls|sqsp|shopify|stripe|ps|pos|zettle|izettle|heartland|cke)\s*\*\s*/i;
const FILLER = new Set(['the', 'and', 'of', 'llc', 'inc', 'co', 'company', 'corp', 'ltd']);

export const words = (s) => String(s || '').replace(PREFIX, '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/&/g, ' and ').replace(/['’`.]/g, '').replace(/#\s*\d+/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()
  .split(' ').filter((w) => w && !FILLER.has(w) && !/^\d+$/.test(w));

// Do two shop names mean the same shop? Card names are often cut short ("GLIDE SURF C").
export function sameName(a, b) {
  const A = words(a), B = words(b);
  if (!A.length || !B.length) return false;
  const hit = (x, ys) => ys.some((y) => x === y || (x.length >= 3 && y.length >= 3 && (x.startsWith(y) || y.startsWith(x))));
  const small = A.length <= B.length ? A : B, big = small === A ? B : A;
  const n = small.filter((w) => hit(w, big)).length;
  if (n === 0) return false;
  if (small.length === 1) return small[0].length >= 4 && n === 1;   // one-word names must be a real word, not "a"
  return n / small.length >= 0.6;
}

export const zipOf = (s) => { const m = String(s || '').match(/\b(\d{5})(?:-\d{4})?\b(?!.*\b\d{5}\b)/); return m ? m[1] : ''; };
const cityOf = (address) => { const p = String(address || '').split(',').map((x) => x.trim()); return p.length >= 3 ? p[p.length - 3] : ''; };
const sameCity = (a, b) => !!a && !!b && words(a).join(' ') === words(b).join(' ');

// Is this purchase happening at the shop this balance was given for?
export function shopMatches(balance, m) {
  if (m.network_id && (balance.merchant_ids || []).includes(m.network_id)) return true;   // seen here before
  const shop = balance.shop || {};
  if (!sameName(shop.name, m.name)) return false;
  const zip = zipOf(shop.address), mzip = String(m.postal_code || '').slice(0, 5);
  if (zip && mzip) return zip === mzip;
  return sameCity(cityOf(shop.address), m.city);
}

const WHY = {
  cash: 'Gift money can’t be taken out as cash.',
  online: 'Gift money is for paying in person at the shop.',
  chain: 'Gift money only works at local businesses.',
  no_gift_here: 'You don’t have a gift for this shop.',
  not_open: 'This gift opens on your birthday.',
  not_enough: 'Not enough gift money left here. Pay the rest another way.',
  card_off: 'This card is turned off.',
  wrong_shop: 'This gift is for a different shop.',
  used_up: 'This gift is all spent.',
};
export const reasonText = (r) => WHY[r] || 'Declined.';

// purchase: {amount_cents, method ('contactless','chip','swipe','keyed_in','online'), merchant: {name, city, postal_code, category_code, network_id}}
// Returns {ids: balance ids to use, reason: '' (let the database decide) or why it is declined}.
export function decide(purchase, balances, now = Date.now()) {
  const m = purchase.merchant || {};
  if (CASH.has(String(m.category_code || ''))) return { ids: [], reason: 'cash' };
  if (purchase.method === 'online') return { ids: [], reason: 'online' };
  if (knownChain(m.name)) return { ids: [], reason: 'chain' };
  const here = balances.filter((b) => b.remaining_cents > 0 && shopMatches(b, m));
  if (!here.length) return { ids: [], reason: 'no_gift_here' };
  const open = here.filter((b) => Date.parse(b.available_at || 0) <= now);
  if (!open.length) return { ids: [], reason: 'not_open' };
  return { ids: open.map((b) => b.id), reason: '' };
}
