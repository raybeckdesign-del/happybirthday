// Stripe calls this when someone taps their Givelo card at a counter, and we answer yes or no
// within 2 seconds. It also hears about canceled purchases, final amounts (tips) and refunds,
// so the gift balances stay right. In Stripe: Developers -> Webhooks -> add this address
// (https://<your app>/api/issuing) with the events issuing_authorization.request,
// issuing_authorization.updated and issuing_transaction.created; put its signing secret in
// Vercel as STRIPE_ISSUING_WEBHOOK_SECRET. Add payment_intent.succeeded to the same webhook too:
// it marks a gift paid if someone paid with Apple Pay, Google Pay or a card and closed the app right away.
import { db } from './_db.js';
import { settleIntent } from './_stripepay.js';
import { decide } from './_wallet.js';
import { fromStripe } from './_stripe.js';

export const config = { api: { bodyParser: false } };

const rawBody = (req) => new Promise((ok, bad) => {
  if (typeof req.body === 'string') return ok(req.body);
  const parts = []; req.on('data', (c) => parts.push(c)); req.on('end', () => ok(Buffer.concat(parts).toString('utf8'))); req.on('error', bad);
});
const merchantOf = (a) => ({
  name: a.merchant_data?.name || '', city: a.merchant_data?.city || '', postal_code: a.merchant_data?.postal_code || '',
  category_code: a.merchant_data?.category_code || '', network_id: a.merchant_data?.network_id || '',
});

// Decide one purchase for one person: used here for real taps and by api/wallet.js for test purchases.
export async function authorize({ id, user, amount, method, merchant, test }) {
  const balances = await db(`balances?user_id=eq.${user}&remaining_cents=gt.0&select=id,shop,remaining_cents,merchant_ids,available_at`);
  const d = decide({ amount_cents: amount, method, merchant }, balances || []);
  const r = await db('rpc/card_hold', { method: 'POST', body: { p_auth: id, p_user: user, p_amount: amount, p_balances: d.ids, p_merchant: merchant, p_test: !!test, p_reason: d.reason } });
  return r;
}

async function heldOf(id) { const [a] = await db(`card_auths?id=eq.${encodeURIComponent(id)}&select=held_cents,approved`); return a || null; }

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const raw = await rawBody(req);
  if (!fromStripe(raw, req.headers['stripe-signature'])) return res.status(400).json({ error: 'Not from Stripe' });
  let ev; try { ev = JSON.parse(raw); } catch { return res.status(400).json({ error: 'Bad body' }); }
  const o = ev.data?.object || {};

  if (ev.type === 'issuing_authorization.request') {
    // Any problem answers "declined": better a declined tap than money spent at the wrong shop.
    let approved = false;
    try {
      const [card] = await db(`wallet_cards?card=eq.${encodeURIComponent(o.card?.id || '')}&select=user_id,status`);
      const amount = Math.abs(o.pending_request?.amount ?? o.amount ?? 0);
      if (card && card.status === 'active' && (o.pending_request?.currency || o.currency) === 'usd') {
        const r = await authorize({ id: o.id, user: card.user_id, amount, method: o.authorization_method, merchant: merchantOf(o), test: !ev.livemode });
        approved = !!r?.approved;
      } else if (card) {
        await db('rpc/card_hold', { method: 'POST', body: { p_auth: o.id, p_user: card.user_id, p_amount: amount, p_balances: [], p_merchant: merchantOf(o), p_test: !ev.livemode, p_reason: 'card_off' } });
      }
    } catch (e) { console.error('authorization failed', e.message); }
    res.setHeader('Stripe-Version', ev.api_version || '2024-06-20');
    return res.status(200).json({ approved });
  }

  try {
    if (ev.type === 'payment_intent.succeeded' && o.metadata?.ref) {
      const r = await settleIntent(db, o.id);
      if (!r.ok) console.error('payment not settled', o.id, r.error);
    }
    if (ev.type === 'issuing_authorization.updated') {
      // Canceled, or the shop asked for less: give the difference back.
      const a = await heldOf(o.id);
      if (a?.approved) {
        const keep = o.status === 'reversed' ? 0 : o.status === 'pending' ? Math.abs(o.amount || 0) : a.held_cents;
        if (keep < a.held_cents) await db('rpc/card_release', { method: 'POST', body: { p_auth: o.id, p_cents: a.held_cents - keep } });
      }
    }
    if (ev.type === 'issuing_transaction.created' && o.authorization) {
      const a = await heldOf(o.authorization);
      if (a?.approved) {
        const cents = Math.abs(o.amount || 0);
        if (o.type === 'refund') await db('rpc/card_release', { method: 'POST', body: { p_auth: o.authorization, p_cents: cents } });
        else if (o.type === 'capture' && cents > a.held_cents) await db('rpc/card_extra', { method: 'POST', body: { p_auth: o.authorization, p_cents: cents - a.held_cents } });
        else if (o.type === 'capture' && cents < a.held_cents) await db('rpc/card_release', { method: 'POST', body: { p_auth: o.authorization, p_cents: a.held_cents - cents } });
      }
    }
  } catch (e) { console.error('card update failed', e.message); return res.status(500).json({ error: 'Try again' }); }
  return res.status(200).json({ received: true });
}
