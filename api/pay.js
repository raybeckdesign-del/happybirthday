// Pay for a gift or a group gift chip-in with Venmo or PayPal (PayPal Checkout).
// Vercel settings needed: PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_ENV ("sandbox" or "live"),
// and SUPABASE_SERVICE_KEY (Supabase secret key, server only: it lets this function mark things paid).
//
// POST /api/pay {action: "create", kind: "gift"|"chip", id}  -> {orderID}
// POST /api/pay {action: "capture", orderID}                  -> {ok: true}
// The amount always comes from the database, never from the browser.

// Keys pasted into Vercel sometimes pick up spaces or line breaks; keys never contain them.
const env = name => String(process.env[name] || '').replace(/\s+/g, '');
// Never show a key in an error message.
const hideKeys = t => String(t).replace(/"[^"]*"|'[^']*'/g, '[hidden]').replace(/sb_secret_\S*|sb_publishable_\S*|eyJ[\w.-]{20,}/g, '[hidden]');

import { cardsOn, catalog, deliverCard, checkCards } from './_cards.js';

const PP = () => (process.env.PAYPAL_ENV === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com');

async function signedInUser(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const r = await fetch(`${process.env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: auth },
  });
  return r.ok ? r.json() : null;
}

// Database calls as the server (bypasses row rules, so every check is done here).
async function db(path, { method = 'GET', body, prefer } = {}) {
  const key = env('SUPABASE_SERVICE_KEY');
  const headers = { apikey: key, 'Content-Type': 'application/json', Prefer: prefer || 'return=representation' };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`; // older service_role keys
  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${path}`, { method, headers, body: body && JSON.stringify(body) });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const msg = String(data?.message || data?.msg || '');
    const why = /permission denied/i.test(msg) ? 'The server key works but has no table access yet. Run supabase/server-access.sql in Supabase.'
      : r.status === 401 || r.status === 403 ? `Supabase rejected SUPABASE_SERVICE_KEY (${msg.slice(0, 60) || r.status}). In Vercel, use the Supabase secret key (sb_secret_...) or the service_role key, then redeploy.`
      : r.status === 404 ? (path.startsWith('gift_cards') ? 'The gift card table is missing. Run supabase/gift-cards.sql in Supabase.' : 'A payments table is missing. Run supabase/payments.sql in Supabase.')
      : `Database error ${r.status}: ${String(data?.message || '').slice(0, 120)}`;
    throw Object.assign(new Error(why), { tell: true });
  }
  return data;
}

async function paypalToken() {
  const basic = Buffer.from(`${env('PAYPAL_CLIENT_ID')}:${env('PAYPAL_CLIENT_SECRET')}`).toString('base64');
  const r = await fetch(`${PP()}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(r.status === 401
    ? `PayPal rejected the app keys. Check PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET in Vercel come from the same ${process.env.PAYPAL_ENV === 'live' ? 'Live' : 'Sandbox'} app, then redeploy.`
    : `PayPal sign-in failed (${r.status}).`), { tell: true });
  return j.access_token;
}

async function paypal(path, body, extra = {}) {
  const r = await fetch(`${PP()}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${await paypalToken()}`, 'Content-Type': 'application/json', ...extra },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
}

// What the signed-in person owes for this gift or chip-in, or null.
async function whatIsOwed(user, kind, id) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id))) return null;
  if (kind === 'gift') {
    const [g] = await db(`gifts?id=eq.${id}&select=id,from_user,amount,label,paid_at,spot`);
    if (!g || g.from_user !== user.id || g.paid_at || !(g.amount > 0)) return null;
    // A brand gift card: make sure it can actually be bought before taking any money.
    if (g.spot?.product && cardsOn()) {
      const b = (await catalog()).find(p => p.id === g.spot.product);
      if (!b) throw Object.assign(new Error('That gift card brand is not available right now. Pick another one.'), { tell: true, plain: true });
      if (!(g.amount >= b.min && g.amount <= b.max)) throw Object.assign(new Error(`${b.name} gift cards are $${b.min} to $${b.max}.`), { tell: true, plain: true });
    }
    return { amount: g.amount, label: g.label || 'A gift' };
  }
  if (kind === 'chip') {
    const [c] = await db(`chips?pot=eq.${id}&user_id=eq.${user.id}&select=amount,paid_at`);
    const [p] = await db(`pots?id=eq.${id}&select=spot`);
    if (!c || c.paid_at || !p) return null;
    return { amount: c.amount, label: `Group gift: money to spend at ${p.spot?.name || 'a local spot'}` };
  }
  return null;
}

async function markPaid(pay, capture, method) {
  await db(`payments?id=eq.${encodeURIComponent(pay.id)}`, { method: 'PATCH', body: { status: 'paid', capture_id: capture?.id || null, method } });
  const now = new Date().toISOString();
  if (pay.kind === 'gift') await db(`gifts?id=eq.${pay.ref}`, { method: 'PATCH', body: { paid_at: now } });
  else await db(`chips?pot=eq.${pay.ref}&user_id=eq.${pay.user_id}`, { method: 'PATCH', body: { paid_at: now } });
}

// Practice-mode self-check: tests each setting and says which one is wrong.
// Shows only the kind of key, its length and its last 4 characters, never the key.
function describeKey(k) {
  if (!k) return 'missing';
  const type = k.startsWith('sb_secret_') ? 'a secret key (sb_secret_)' : k.startsWith('sb_publishable_') ? 'a PUBLISHABLE key, which is the wrong one'
    : k.startsWith('eyJ') ? 'a legacy JWT key (anon or service_role)' : 'not a Supabase key';
  return `${type}, ${k.length} characters, ending in ...${k.slice(-4)}`;
}
async function checkSetup() {
  const out = [];
  const add = (ok, item, detail) => out.push({ ok, item, detail });
  if (process.env.PAYPAL_ENV === 'live') { add(false, 'Self-check', 'Turned off in live mode.'); return { checks: out }; }
  const url = String(process.env.SUPABASE_URL || '').trim(), key = env('SUPABASE_SERVICE_KEY');
  add(!!url, 'SUPABASE_URL', url ? url.replace(/^https:\/\//, '') : 'missing');
  add(key.startsWith('sb_secret_') || key.startsWith('eyJ'), 'SUPABASE_SERVICE_KEY', describeKey(key));
  if (key.startsWith('eyJ')) {
    try { const role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role; add(role === 'service_role', 'Key role', role === 'service_role' ? 'service_role (right)' : `${role} (wrong: use service_role)`); } catch { add(false, 'Key role', 'unreadable key'); }
  }
  if (url && key) {
    try {
      const h = { apikey: key }; if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`;
      const r = await fetch(`${url}/rest/v1/payments?select=id&limit=1`, { headers: h });
      const j = await r.json().catch(() => ({}));
      add(r.ok, 'Supabase accepts the key', r.ok ? 'yes' : `no: ${hideKeys(j.message || r.status)}`);
    } catch (e) { add(false, 'Supabase accepts the key', 'could not reach Supabase'); }
  }
  const cid = env('PAYPAL_CLIENT_ID'), sec = env('PAYPAL_CLIENT_SECRET');
  add(!!cid, 'PAYPAL_CLIENT_ID', cid ? `${cid.length} characters, ending in ...${cid.slice(-4)}` : 'missing');
  add(!!sec, 'PAYPAL_CLIENT_SECRET', sec ? `${sec.length} characters, ending in ...${sec.slice(-4)}` : 'missing');
  add(process.env.PAYPAL_ENV === 'sandbox', 'PAYPAL_ENV', process.env.PAYPAL_ENV ? `"${process.env.PAYPAL_ENV}"` : 'missing (should be sandbox)');
  if (cid && sec) {
    try { await paypalToken(); add(true, 'PayPal accepts the keys', 'yes'); }
    catch (e) { add(false, 'PayPal accepts the keys', `no: ${e.tell ? e.message : 'could not reach PayPal'}`); }
  }
  await checkCards(add);
  return { checks: out };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  if ((req.body || {}).action !== 'check' && (!env('PAYPAL_CLIENT_ID') || !env('PAYPAL_CLIENT_SECRET') || !env('SUPABASE_SERVICE_KEY')))
    return res.status(500).json({ error: 'Payments are not set up yet.' });
  let user;
  try { user = await signedInUser(req); } catch { user = null; }
  if (!user) return res.status(401).json({ error: 'Sign in to pay.' });

  const { action, kind, id, orderID, source } = req.body || {};
  if (action === 'check') return res.status(200).json(await checkSetup());
  try {
    if (action === 'create') {
      const owed = await whatIsOwed(user, kind, id);
      if (!owed) return res.status(400).json({ error: 'Nothing to pay for here, or it is already paid.' });
      const r = await paypal('/v2/checkout/orders', {
        intent: 'CAPTURE',
        // Gifts are digital: no shipping address, and show our name instead of the PayPal app's.
        application_context: { brand_name: 'Happy Birthday', shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW' },
        // Newer form of the same settings, which the Venmo and PayPal screens read.
        ...(source === 'venmo' || source === 'paypal'
          ? { payment_source: { [source]: { experience_context: { brand_name: 'Happy Birthday', shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW' } } } } : {}),
        purchase_units: [{
          amount: { currency_code: 'USD', value: owed.amount.toFixed(2) },
          description: owed.label.slice(0, 127),
          custom_id: `${kind}:${id}`,
        }],
      });
      if (!r.ok) { console.error('create order', r.status, JSON.stringify(r.data).slice(0, 400)); return res.status(502).json({ error: `PayPal could not start the payment: ${String(r.data?.details?.[0]?.description || r.data?.message || r.status).slice(0, 160)}` }); }
      await db('payments', { method: 'POST', body: { id: r.data.id, user_id: user.id, kind, ref: id, amount: owed.amount } });
      return res.status(200).json({ orderID: r.data.id });
    }

    if (action === 'capture') {
      if (!/^[A-Z0-9]{5,40}$/.test(String(orderID))) return res.status(400).json({ error: 'Bad order.' });
      const [pay] = await db(`payments?id=eq.${orderID}&select=*`);
      if (!pay || pay.user_id !== user.id) return res.status(404).json({ error: 'Payment not found.' });
      if (pay.status === 'paid') return res.status(200).json({ ok: true });
      let r = await paypal(`/v2/checkout/orders/${orderID}/capture`, {}, { 'PayPal-Request-Id': `cap-${orderID}` });
      if (!r.ok && r.data?.details?.[0]?.issue === 'ORDER_ALREADY_CAPTURED') r = await paypal(`/v2/checkout/orders/${orderID}`);
      const cap = r.data?.purchase_units?.[0]?.payments?.captures?.[0];
      const paidOk = r.ok && r.data.status === 'COMPLETED' && cap?.status === 'COMPLETED'
        && cap.amount?.currency_code === 'USD' && Number(cap.amount.value) === pay.amount;
      if (!paidOk) {
        console.error('capture', r.status, JSON.stringify(r.data).slice(0, 400));
        const declined = r.data?.details?.[0]?.issue === 'INSTRUMENT_DECLINED';
        return res.status(402).json({ error: declined ? 'That payment was declined. Try another way to pay.' : 'The payment did not go through.', retry: declined });
      }
      const method = r.data.payment_source ? Object.keys(r.data.payment_source)[0] : 'paypal';
      await markPaid(pay, cap, method);
      // A brand gift: buy the real gift card now. If that fails, the payment still counts
      // and the card is retried when the recipient opens the gift.
      if (pay.kind === 'gift' && cardsOn()) await deliverCard(db, pay.ref).catch(e => console.error('card', hideKeys(e?.message || e)));
      return res.status(200).json({ ok: true, method });
    }
    if (action === 'catalog') {
      if (!cardsOn()) return res.status(200).json({ brands: [] });
      return res.status(200).json({ brands: await catalog() });
    }

    // The recipient (or sender) asks again for a paid brand gift's card, e.g. after a hiccup.
    if (action === 'card') {
      if (!/^[0-9a-f-]{36}$/i.test(String(id))) return res.status(400).json({ error: 'Bad gift.' });
      const [g] = await db(`gifts?id=eq.${id}&select=from_user,to_user`);
      if (!g || (g.to_user !== user.id && g.from_user !== user.id)) return res.status(404).json({ error: 'Gift not found.' });
      const c = cardsOn() ? await deliverCard(db, id) : null;
      // Only the recipient ever gets the link.
      return res.status(200).json({ status: c?.status || 'none', link: g.to_user === user.id && c?.status === 'ready' ? c.link : undefined });
    }
    return res.status(400).json({ error: 'Unknown action.' });
  } catch (e) {
    if (e.plain) return res.status(400).json({ error: e.message });
    console.error('pay failed', hideKeys(e?.stack || e));
    const detail = process.env.PAYPAL_ENV === 'live' ? '' : ` (${hideKeys(e?.message || e).slice(0, 160)})`; // practice mode only
    return res.status(500).json({ error: e.tell ? `Payment setup problem: ${e.message}` : `Something went wrong with the payment. You were not charged; try again.${detail}` });
  }
}
