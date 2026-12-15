// Stripe calls for the Givelo card (Stripe Issuing). The secret key stays on the server:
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

export async function stripe(path, params, method = 'POST') {
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: { Authorization: `Bearer ${key()}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: method === 'GET' ? undefined : form(params || {}, '', []).join('&'),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    let msg = String(data?.error?.message || `Stripe error ${r.status}`);
    // Don't show members Stripe's setup links; say it plainly instead.
    if (/set up to use Issuing/i.test(msg)) msg = 'Givelo cards aren’t switched on yet. Please try again later.';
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
