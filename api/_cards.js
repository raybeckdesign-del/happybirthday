// Real brand gift cards through Tremendous (https://developers.tremendous.com).
// Vercel settings: TREMENDOUS_API_KEY, and TREMENDOUS_ENV = "live" only when going live
// (anything else uses the free Tremendous sandbox, where cards are pretend).
// Files that start with _ are helpers, not web addresses.

const key = () => String(process.env.TREMENDOUS_API_KEY || '').replace(/\s+/g, '');
export const cardsOn = () => !!key();
export const cardsLive = () => process.env.TREMENDOUS_ENV === 'live';
const base = () => (cardsLive() ? 'https://www.tremendous.com/api/v2' : 'https://testflight.tremendous.com/api/v2');

async function trem(path, body) {
  const r = await fetch(`${base()}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data };
}
const tremError = r => r.status === 401 || r.status === 403
  ? `Tremendous rejected TREMENDOUS_API_KEY. Make a ${cardsLive() ? 'production' : 'sandbox'} API key in Tremendous, put it in Vercel, then redeploy.`
  : `Tremendous said: ${String(r.data?.errors?.message || r.data?.message || r.status).slice(0, 160)}`;

// US gift cards for brands, kept for an hour.
let cache = { at: 0, list: [] };
export async function catalog() {
  if (Date.now() - cache.at < 3600e3 && cache.list.length) return cache.list;
  const r = await trem('/products?country=US&currency=USD');
  if (!r.ok) throw Object.assign(new Error(tremError(r)), { tell: true });
  const list = (r.data.products || [])
    .filter(p => p.category === 'merchant_card' && (p.currency_codes || []).includes('USD')
      && (!p.countries?.length || p.countries.some(c => c.abbr === 'US')))
    .map(p => {
      const skus = p.skus || [], mins = skus.map(s => +s.min).filter(n => n > 0), maxs = skus.map(s => +s.max).filter(n => n > 0);
      const min = Math.max(1, Math.ceil(mins.length ? Math.min(...mins) : 5));
      const max = Math.min(500, Math.floor(maxs.length ? Math.max(...maxs) : 500));
      const img = (p.images || []).find(i => i.type === 'logo') || (p.images || []).find(i => i.type === 'card') || p.images?.[0];
      return { id: p.id, name: p.name, image: /^https:\/\//.test(img?.src || '') ? img.src : '', min, max };
    })
    .filter(p => p.min <= p.max)
    .sort((a, b) => a.name.localeCompare(b.name));
  cache = { at: Date.now(), list };
  return list;
}

// Buy the gift card for a paid brand gift and save its redeem link. Safe to call again:
// Tremendous treats a repeated external_id as the same order, so it never buys twice.
export async function deliverCard(db, giftId) {
  if (!cardsOn()) return null;
  const [g] = await db(`gifts?id=eq.${giftId}&select=id,to_user,amount,spot,paid_at`);
  if (!g || !g.paid_at || !g.spot?.product) return null;
  const [have] = await db(`gift_cards?gift=eq.${giftId}&select=*`);
  if (have?.status === 'ready') return have;
  const save = async row => {
    const [out] = await db('gift_cards?on_conflict=gift', { method: 'POST', prefer: 'resolution=merge-duplicates,return=representation',
      body: { ...row, gift: giftId, updated_at: new Date().toISOString() } });
    return out;
  };
  const fail = error => save({ status: 'failed', error: String(error).slice(0, 300) });

  const product = (await catalog()).find(p => p.id === g.spot.product);
  if (!product) return fail('That brand is no longer available.');
  if (!(g.amount >= product.min && g.amount <= product.max)) return fail(`${product.name} cards are $${product.min} to $${product.max}.`);
  await save({ status: 'pending', error: null });

  const [who] = await db(`profiles?id=eq.${g.to_user}&select=name`);
  const r = await trem('/orders', {
    external_id: `hb-gift-${giftId}`,
    payment: { funding_source_id: 'balance' },
    reward: {
      value: { denomination: g.amount, currency_code: 'USD' },
      delivery: { method: 'LINK' },
      recipient: { name: String(who?.name || 'Friend').slice(0, 60) },
      products: [product.id],
    },
  });
  if (!r.ok) { console.error('tremendous order', r.status, JSON.stringify(r.data).slice(0, 400)); return fail(tremError(r)); }
  const order = r.data.order || {}, reward = order.rewards?.[0] || {};
  let link = reward.delivery?.link || '';
  if (!link && reward.id) {
    const l = await trem(`/rewards/${reward.id}/generate_link`, {});
    link = l.data?.reward?.link || '';
  }
  if (!/^https:\/\//.test(link)) {
    const waiting = /approval/i.test(order.status || '');
    return save({ status: waiting ? 'pending' : 'failed', order_id: order.id || null, reward_id: reward.id || null,
      error: waiting ? 'Waiting for approval in Tremendous.' : 'Tremendous did not return a link.' });
  }
  return save({ status: 'ready', link, order_id: order.id || null, reward_id: reward.id || null, error: null });
}

// For the payment self-check.
export async function checkCards(add) {
  const k = key();
  add(!!k, 'TREMENDOUS_API_KEY', k ? `${k.length} characters, ending in ...${k.slice(-4)}` : 'missing (brand gift cards stay off)');
  if (!k) return;
  add(true, 'TREMENDOUS_ENV', cardsLive() ? 'live (real cards)' : 'sandbox (pretend cards)');
  try {
    const r = await trem('/funding_sources');
    add(r.ok, 'Tremendous accepts the key', r.ok ? 'yes' : `no: ${tremError(r)}`);
    if (r.ok) { const n = (await catalog()).length; add(n > 0, 'Gift card brands', `${n} available`); }
  } catch (e) { add(false, 'Tremendous accepts the key', e.tell ? e.message : 'could not reach Tremendous'); }
}
