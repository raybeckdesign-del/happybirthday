// Paying for a gift with Apple Pay, Google Pay or a card, through Stripe.
// Uses STRIPE_SECRET_KEY on the server and STRIPE_PUBLISHABLE_KEY (public) in the browser.
// The amount always comes from the database (whatIsOwed), never from the browser.
import { stripe } from './_stripe.js';
import { feeCents } from './_fee.js';

export const stripePayOn = () => /^pk_(test|live)_/.test(String(process.env.STRIPE_PUBLISHABLE_KEY || '').trim())
  && /^(sk|rk)_(test|live)_/.test(String(process.env.STRIPE_SECRET_KEY || '').replace(/\s+/g, ''));

export async function createIntent(db, user, kind, id, owed) {
  const fee = feeCents(owed.amount), cents = owed.amount * 100 + fee;
  const pi = await stripe('payment_intents', {
    amount: cents, currency: 'usd',
    automatic_payment_methods: { enabled: true },
    description: `Wevalla: ${owed.label}`.slice(0, 200),
    statement_descriptor_suffix: 'GIFT',
    metadata: { kind, ref: id, user: user.id },
  });
  await db('payments', { method: 'POST', body: { id: pi.id, user_id: user.id, kind, ref: id, amount: owed.amount, ...(fee ? { fee_cents: fee } : {}) } });
  return { clientSecret: pi.client_secret, id: pi.id };
}

// Marks the gift or chip-in paid once Stripe says the money arrived. Safe to call twice
// (from the app right after paying, and from the Stripe webhook).
export async function settleIntent(db, piId, userId) {
  if (!/^pi_[A-Za-z0-9]{8,64}$/.test(String(piId))) return { ok: false, error: 'Bad payment.' };
  const [pay] = await db(`payments?id=eq.${piId}&select=*`);
  if (!pay || (userId && pay.user_id !== userId)) return { ok: false, error: 'Payment not found.' };
  if (pay.status === 'paid') return { ok: true, method: pay.method };
  const pi = await stripe(`payment_intents/${piId}?expand[]=latest_charge`, null, 'GET');
  const want = pay.amount * 100 + (pay.fee_cents || 0);
  if (pi.status !== 'succeeded' || pi.currency !== 'usd' || pi.amount_received !== want
      || pi.metadata?.ref !== pay.ref || pi.metadata?.kind !== pay.kind) return { ok: false, error: 'The payment did not go through.', status: pi.status };
  const w = pi.latest_charge?.payment_method_details?.card?.wallet?.type;
  const method = w === 'apple_pay' ? 'apple_pay' : w === 'google_pay' ? 'google_pay' : pi.latest_charge?.payment_method_details?.type || 'card';
  await db(`payments?id=eq.${piId}`, { method: 'PATCH', body: { status: 'paid', capture_id: pi.latest_charge?.id || null, method } });
  const now = new Date().toISOString();
  if (pay.kind === 'gift') await db(`gifts?id=eq.${pay.ref}&paid_at=is.null`, { method: 'PATCH', body: { paid_at: now } });
  else await db(`chips?pot=eq.${pay.ref}&user_id=eq.${pay.user_id}&paid_at=is.null`, { method: 'PATCH', body: { paid_at: now } });
  return { ok: true, method };
}
