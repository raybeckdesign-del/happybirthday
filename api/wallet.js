// The Wevalla card, from the app. Every gift has its own card (Stripe Issuing, virtual):
//   card       - save who you are to the card company (once), and turn on a gift's card
//   giftcard   - turn on one gift's card once you're set up
//   reveal     - lets Stripe.js show a gift card's number to its owner
//   simulate   - a pretend purchase that runs the real counter rules (test mode only)
//   undotests  - give back the money pretend purchases took (test mode only)
import crypto from 'node:crypto';
import { db, signedInUser } from './_db.js';
import { stripe, stripeOn, stripeLive, createCard } from './_stripe.js';
import { authorize } from './issuing.js';
import { reasonText } from './_wallet.js';

const isId = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ''));
const tell = (m) => Object.assign(new Error(m), { tell: true });

// Make one gift's own card (once). It only works where that gift is for: api/issuing.js checks every tap.
async function giftCard(user, id, holder) {
  if (!isId(id)) throw tell('Pick a gift.');
  const [g] = await db(`balances?id=eq.${id}&user_id=eq.${user.id}&select=id,card,card_last4,card_status,shop`);
  if (!g) throw tell('That gift was not found.');
  if (g.card) return { balance: g.id, last4: g.card_last4, status: g.card_status };
  const card = await createCard({
    cardholder: holder, currency: 'usd', type: 'virtual', status: 'active',
    // Cash and money transfers are blocked by Stripe too, on top of our own rules at every tap.
    spending_controls: { blocked_categories: ['automated_cash_disburse', 'manual_cash_disburse', 'wires_money_orders', 'betting_casino_gambling'] },
    metadata: { user: user.id, gift: g.id, shop: String(g.shop?.name || '').slice(0, 100) },
  });
  const saved = await db(`balances?id=eq.${g.id}&card=is.null`, { method: 'PATCH', body: { card: card.id, card_last4: card.last4 || '', card_status: 'active' } });
  if (!saved?.length) {
    // Two taps at once: keep the first card, cancel this one.
    await stripe(`issuing/cards/${card.id}`, { status: 'canceled' }).catch(() => {});
    const [now] = await db(`balances?id=eq.${g.id}&select=card_last4,card_status`);
    return { balance: g.id, last4: now?.card_last4 || '', status: now?.card_status || 'active' };
  }
  return { balance: g.id, last4: card.last4 || '', status: 'active' };
}

const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  if (!process.env.SUPABASE_SERVICE_KEY) return res.status(500).json({ error: 'The card is not set up yet (missing SUPABASE_SERVICE_KEY).' });
  let user;
  try { user = await signedInUser(req); } catch { user = null; }
  if (!user) return res.status(401).json({ error: 'Sign in first.' });
  const b = req.body || {};

  try {
    if (b.action === 'simulate') {
      if (stripeLive()) return res.status(400).json({ error: 'Test purchases are off once the card is live.' });
      const amount = Math.round(Number(b.amount) * 100);
      if (!(amount >= 1 && amount <= 100000)) return res.status(400).json({ error: 'Enter an amount.' });
      const merchant = { name: text(b.name, 40), city: text(b.city, 30), postal_code: text(b.zip, 10), category_code: text(b.mcc, 4) || '5999', network_id: '' };
      if (!merchant.name) return res.status(400).json({ error: 'Enter the shop’s name.' });
      const method = b.online ? 'online' : 'contactless';
      const r = await authorize({ id: 'sim_' + crypto.randomUUID(), user: user.id, amount, method, merchant, test: true, gift: isId(b.gift) ? b.gift : null });
      return res.status(200).json({ approved: !!r?.approved, reason: r?.reason || '', text: r?.approved ? 'Approved' : reasonText(r?.reason) });
    }

    if (b.action === 'undotests') {
      if (stripeLive()) return res.status(400).json({ error: 'Test purchases are off once the card is live.' });
      const tests = await db(`card_auths?user_id=eq.${user.id}&test=eq.true&id=like.sim_*&select=id,held_cents`);
      for (const a of tests || []) if (a.held_cents > 0) await db('rpc/card_release', { method: 'POST', body: { p_auth: a.id, p_cents: a.held_cents } });
      if ((tests || []).length) await db(`card_auths?user_id=eq.${user.id}&test=eq.true&id=like.sim_*`, { method: 'DELETE', prefer: 'return=minimal' });
      return res.status(200).json({ undone: (tests || []).length });
    }

    // Set up once (who you are to the card company), and turn on a gift's own card.
    if (b.action === 'card') {
      if (!stripeOn()) return res.status(400).json({ error: 'The Wevalla card is coming soon.' });
      const [have] = await db(`wallet_cards?user_id=eq.${user.id}&select=cardholder,status`);
      let holder = have?.cardholder;
      if (!holder) {
        const f = { first: text(b.first, 40), last: text(b.last, 40), line1: text(b.line1, 80), city: text(b.city, 40), state: text(b.state, 2).toUpperCase(), zip: text(b.zip, 10) };
        if (!f.first || !f.last || !f.line1 || !f.city || !/^[A-Z]{2}$/.test(f.state) || !/^\d{5}(-\d{4})?$/.test(f.zip)) return res.status(400).json({ error: 'Fill in your name and full address.' });
        // Stripe needs a mobile number (it texts security codes). US numbers -> +1XXXXXXXXXX.
        const digits = String(b.phone || '').replace(/\D/g, ''), phone = digits.length === 10 ? '+1' + digits : digits.length === 11 && digits[0] === '1' ? '+' + digits : '';
        if (!phone) return res.status(400).json({ error: 'Enter your 10-digit mobile number.' });
        if (!b.agree) return res.status(400).json({ error: 'Please agree to the card terms.' });
        const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || '0.0.0.0';
        // A retry reuses the cardholder made the first time.
        const mine = user.email ? (await stripe(`issuing/cardholders?email=${encodeURIComponent(user.email)}&limit=20`, null, 'GET').catch(() => null))?.data?.find(h => h.metadata?.user === user.id) : null;
        const made = mine ? await stripe(`issuing/cardholders/${mine.id}`, { phone_number: phone }) : await stripe('issuing/cardholders', {
          type: 'individual', name: `${f.first} ${f.last}`, email: user.email || undefined, phone_number: phone,
          billing: { address: { line1: f.line1, city: f.city, state: f.state, postal_code: f.zip, country: 'US' } },
          individual: { first_name: f.first, last_name: f.last, card_issuing: { user_terms_acceptance: { date: Math.floor(Date.now() / 1000), ip } } },
          metadata: { user: user.id },
        });
        holder = made.id;
        await db('wallet_cards', { method: 'POST', body: { user_id: user.id, cardholder: holder, status: 'active' }, prefer: 'resolution=merge-duplicates,return=minimal' });
      }
      if (!b.balance) return res.status(200).json({ holder: true });
      return res.status(200).json({ holder: true, ...(await giftCard(user, b.balance, holder)) });
    }

    if (b.action === 'giftcard') {
      if (!stripeOn()) return res.status(400).json({ error: 'The Wevalla card is coming soon.' });
      const [have] = await db(`wallet_cards?user_id=eq.${user.id}&select=cardholder`);
      if (!have?.cardholder) return res.status(400).json({ error: 'Set up your card details first.' });
      return res.status(200).json(await giftCard(user, b.balance, have.cardholder));
    }

    // A short-lived key so Stripe.js can show this gift card's number to its owner (we never see it).
    if (b.action === 'reveal') {
      const nonce = text(b.nonce, 300);
      if (!nonce || !isId(b.balance)) return res.status(400).json({ error: 'Try again.' });
      const [g] = await db(`balances?id=eq.${b.balance}&user_id=eq.${user.id}&select=card,card_status`);
      if (!g?.card) return res.status(400).json({ error: 'Turn on this gift’s card first.' });
      const k = await stripe('ephemeral_keys', { issuing_card: g.card, nonce }, 'POST', { 'Stripe-Version': '2020-03-02' });
      return res.status(200).json({ secret: k.secret, card: g.card });
    }
  } catch (e) {
    console.error('wallet', e.message);
    return res.status(e.tell ? 400 : 502).json({ error: e.tell ? e.message : 'Something went wrong. Try again.' });
  }
  return res.status(400).json({ error: 'Unknown action' });
}
