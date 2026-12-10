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
async function db(path, { method = 'GET', body } = {}) {
  const key = env('SUPABASE_SERVICE_KEY');
  const headers = { apikey: key, 'Content-Type': 'application/json', Prefer: 'return=representation' };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`; // older service_role keys
  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${path}`, { method, headers, body: body && JSON.stringify(body) });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const msg = String(data?.message || data?.msg || '');
    const why = /permission denied/i.test(msg) ? 'The server key works but has no table access yet. Run supabase/server-access.sql in Supabase.'
      : r.status === 401 || r.status === 403 ? `Supabase rejected SUPABASE_SERVICE_KEY (${msg.slice(0, 60) || r.status}). In Vercel, use the Supabase secret key (sb_secret_...) or the service_role key, then redeploy.`
      : r.status === 404 ? 'A payments table is missing. Run supabase/payments.sql in Supabase.'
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
    const [g] = await db(`gifts?id=eq.${id}&select=id,from_user,amount,label,paid_at`);
    if (!g || g.from_user !== user.id || g.paid_at || !(g.amount > 0)) return null;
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

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  if (!process.env.PAYPAL_CLIENT_ID || !process.env.PAYPAL_CLIENT_SECRET || !process.env.SUPABASE_SERVICE_KEY)
    return res.status(500).json({ error: 'Payments are not set up yet.' });
  let user;
  try { user = await signedInUser(req); } catch { user = null; }
  if (!user) return res.status(401).json({ error: 'Sign in to pay.' });

  const { action, kind, id, orderID } = req.body || {};
  try {
    if (action === 'create') {
      const owed = await whatIsOwed(user, kind, id);
      if (!owed) return res.status(400).json({ error: 'Nothing to pay for here, or it is already paid.' });
      const r = await paypal('/v2/checkout/orders', {
        intent: 'CAPTURE',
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
      return res.status(200).json({ ok: true, method });
    }
    return res.status(400).json({ error: 'Unknown action.' });
  } catch (e) {
    console.error('pay failed', hideKeys(e?.stack || e));
    const detail = process.env.PAYPAL_ENV === 'live' ? '' : ` (${hideKeys(e?.message || e).slice(0, 160)})`; // practice mode only
    return res.status(500).json({ error: e.tell ? `Payment setup problem: ${e.message}` : `Something went wrong with the payment. You were not charged; try again.${detail}` });
  }
}
