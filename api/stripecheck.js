// TEMPORARY, test mode only: shows why Stripe won't make cards (financial account status,
// account capabilities). Returns status fields only, never keys or personal details.
const key = () => String(process.env.STRIPE_SECRET_KEY || '').replace(/\s+/g, '');

async function get(path, headers = {}) {
  try {
    const r = await fetch(`https://api.stripe.com/${path}`, { headers: { Authorization: `Bearer ${key()}`, ...headers } });
    const j = await r.json().catch(() => ({}));
    return { status: r.status, j };
  } catch (e) { return { status: 0, j: { error: { message: e.message } } }; }
}
const pick = (o, ks) => Object.fromEntries(ks.filter(k => o && o[k] !== undefined).map(k => [k, o[k]]));

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!/^(sk|rk)_test_/.test(key())) return res.status(404).json({ error: 'Not available.' });
  const out = {};
  const acct = await get('v1/account');
  out.account = acct.status === 200
    ? { type: acct.j.type, country: acct.j.country, capabilities: acct.j.capabilities, requirements: pick(acct.j.requirements, ['currently_due', 'past_due', 'eventually_due', 'disabled_reason', 'pending_verification', 'errors']) }
    : { http: acct.status, error: acct.j?.error?.message };
  const v1 = await get('v1/treasury/financial_accounts?limit=10');
  out.v1 = v1.status === 200
    ? (v1.j.data || []).map(a => pick(a, ['id', 'status', 'status_details', 'active_features', 'pending_features', 'restricted_features', 'supported_currencies']))
    : { http: v1.status, error: v1.j?.error?.message };
  out.v2 = [];
  for (const v of [null, '2026-11-18.endive', '2026-11-18.preview', '2026-09-30.preview', '2026-06-24.preview', '2026-03-25.preview', '2025-12-15.preview', '2025-10-29.preview', '2025-09-30.preview']) {
    const r = await get('v2/money_management/financial_accounts?limit=10', v ? { 'Stripe-Version': v } : {});
    out.v2.push({ version: v, http: r.status, error: r.j?.error?.message, data: r.j?.data });
    if (r.status === 200) break;
  }
  const V = { 'Stripe-Version': '2026-09-30.preview' };
  const id = acct.j?.id;
  out.v2account = [];
  if (id) for (const q of ['include=configuration.storer&include=configuration.card_creator&include=configuration.merchant&include=requirements&include=identity&include=defaults', 'include=requirements', '']) {
    const r = await get(`v2/core/accounts/${id}${q ? '?' + q : ''}`, V);
    const j = r.j || {};
    out.v2account.push({ q, http: r.status, error: j.error?.message, configuration: j.configuration && Object.fromEntries(Object.entries(j.configuration).map(([k, c]) => [k, c && { applied: c.applied, capabilities: c.capabilities }])), requirements: j.requirements, applied_configurations: j.applied_configurations });
    if (r.status === 200) break;
  }
  const wh = await get('v1/webhook_endpoints?limit=10');
  out.webhooks = wh.status === 200 ? (wh.j.data || []).map(w => pick(w, ['url', 'status', 'enabled_events', 'api_version'])) : { http: wh.status, error: wh.j?.error?.message };
  // pending_webhooks > 0 on an older event means Stripe couldn't deliver it to the app.
  const ev = await get('v1/events?type=payment_intent.succeeded&limit=5');
  out.recentPayments = ev.status === 200 ? (ev.j.data || []).map(e => ({ at: new Date(e.created * 1000).toISOString(), notDelivered: e.pending_webhooks })) : { http: ev.status, error: ev.j?.error?.message };
  res.status(200).json(out);
}
