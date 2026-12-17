// Stripe calls for the Wevalla card (Stripe Issuing). The secret key stays on the server:
// STRIPE_SECRET_KEY (sk_test_... while testing) and STRIPE_ISSUING_WEBHOOK_SECRET (whsec_...) in Vercel.
import crypto from 'node:crypto';

const key = () => String(process.env.STRIPE_SECRET_KEY || '').replace(/\s+/g, '');
export const stripeOn = () => /^(sk|rk)_(test|live)_/.test(key());
export const stripeLive = () => /^(sk|rk)_live_/.test(key());

// {a: {b: 1}, c: [x]} -> a[b]=1&c[0]=x, the way Stripe reads forms.
function form(v, name, out) {
  if (v === undefined || v === null) return out;
  if (Array.isArray(v)) v.forEach((x, i) => form(x, `${name}[${i}]`, out));
  else if (typeof v === 'object') for (const [k, x] of Object.entries(v)) form(x, name ? `${name}[${k}]` : k, out);
  else out.push(`${encodeURIComponent(name)}=${encodeURIComponent(String(v))}`);
  return out;
}

export async function stripe(path, params, method = 'POST', extra = {}) {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/x-www-form-urlencoded', ...extra },
    body: method === 'GET' ? undefined : form(params || {}, '', []).join('&'),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    let msg = String(data?.error?.message || `Stripe error ${r.status}`);
    // Don't show members Stripe's setup links; say it plainly instead.
    if (/set up to use Issuing|FinancialAccount .* status is pending/i.test(msg)) msg = 'Wevalla cards aren’t switched on yet. Please try again later.';
    throw Object.assign(new Error(msg.slice(0, 200)), { tell: true });
  }
  return data;
}

// Checks that a webhook really came from Stripe (the Stripe-Signature header).
export function fromStripe(raw, header, secret = String(process.env.STRIPE_ISSUING_WEBHOOK_SECRET || '').trim()) {
  if (!secret || !header) return false;
  const parts = String(header).split(',').map((p) => p.split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const want = crypto.createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex');
  return sigs.some((s) => s.length === want.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(want)));
}

// Some Stripe accounts pay for cards from a "financial account" and refuse to make a card
// without one. Find it: STRIPE_FINANCIAL_ACCOUNT in Vercel if set, else ask Stripe (v1 Treasury,
// then the newer v2 list). Remembered while the server stays warm.
let faCache;
async function getJson(path, headers = {}) {
  try {
    const r = await fetch(`https://api.stripe.com/${path}`, { headers: { Authorization: `Bearer ${key()}`, ...headers } });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
const usable = list => (list || []).find(a => !a.status || a.status === 'open' || a.status === 'active') || (list || [])[0];
export async function financialAccount() {
  const set = String(process.env.STRIPE_FINANCIAL_ACCOUNT || '').trim();
  if (set) return set;
  if (faCache) return faCache;
  let a = usable((await getJson('v1/treasury/financial_accounts?limit=10'))?.data);
  for (const v of a ? [] : [null, '2026-11-18.endive', '2026-09-30.preview', '2026-06-24.preview', '2026-03-25.preview', '2025-12-15.preview', '2025-10-29.preview', '2025-09-30.preview']) {
    a = usable((await getJson('v2/money_management/financial_accounts?limit=10', v ? { 'Stripe-Version': v } : {}))?.data);
    if (a) break;
  }
  return (faCache = a?.id || null);
}

// Make a card; if Stripe wants a financial account, attach one (trying both names Stripe uses).
export async function createCard(params) {
  try { return await stripe('issuing/cards', params); }
  catch (e) { if (!/financial account/i.test(e.message)) throw e; }
  const fa = await financialAccount();
  if (!fa) throw Object.assign(new Error('Stripe wants a financial account for cards, and none was found. Add STRIPE_FINANCIAL_ACCOUNT (fa_...) in Vercel.'), { tell: true });
  try { return await stripe('issuing/cards', { ...params, financial_account: fa }); }
  catch (e) { if (!/financial_account|financial account|unknown parameter/i.test(e.message)) throw e; }
  return stripe('issuing/cards', { ...params, financial_account_v2: fa });
}
