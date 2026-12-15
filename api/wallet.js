// The Givelo card, from the app:
//   card       - make this person's virtual card (Stripe Issuing), once
//   simulate   - a pretend purchase that runs the real counter rules (test mode only)
//   undotests  - give back the money pretend purchases took (test mode only)
import crypto from 'node:crypto';
import { db, signedInUser } from './_db.js';
import { stripe, stripeOn, stripeLive, createCard } from './_stripe.js';
import { authorize } from './issuing.js';
import { reasonText } from './_wallet.js';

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
      const r = await authorize({ id: 'sim_' + crypto.randomUUID(), user: user.id, amount, method, merchant, test: true });
      return res.status(200).json({ approved: !!r?.approved, reason: r?.reason || '', text: r?.approved ? 'Approved' : reasonText(r?.reason) });
    }

    if (b.action === 'undotests') {
      if (stripeLive()) return res.status(400).json({ error: 'Test purchases are off once the card is live.' });
      const tests = await db(`card_auths?user_id=eq.${user.id}&test=eq.true&id=like.sim_*&select=id,held_cents`);
      for (const a of tests || []) if (a.held_cents > 0) await db('rpc/card_release', { method: 'POST', body: { p_auth: a.id, p_cents: a.held_cents } });
      if ((tests || []).length) await db(`card_auths?user_id=eq.${user.id}&test=eq.true&id=like.sim_*`, { method: 'DELETE', prefer: 'return=minimal' });
      return res.status(200).json({ undone: (tests || []).length });
    }

    if (b.action === 'card') {
      if (!stripeOn()) return res.status(400).json({ error: 'The Givelo card is coming soon.' });
      const [have] = await db(`wallet_cards?user_id=eq.${user.id}&select=last4,status`);
      if (have) return res.status(200).json(have);
      const f = { first: text(b.first, 40), last: text(b.last, 40), line1: text(b.line1, 80), city: text(b.city, 40), state: text(b.state, 2).toUpperCase(), zip: text(b.zip, 10) };
      // Stripe needs a mobile number (it texts security codes). US numbers -> +1XXXXXXXXXX.
      const digits = String(b.phone || '').replace(/\D/g, ''), phone = digits.length === 10 ? '+1' + digits : digits.length === 11 && digits[0] === '1' ? '+' + digits : '';
      if (!phone) return res.status(400).json({ error: 'Enter your 10-digit mobile number.' });
      if (!f.first || !f.last || !f.line1 || !f.city || !/^[A-Z]{2}$/.test(f.state) || !/^\d{5}(-\d{4})?$/.test(f.zip)) return res.status(400).json({ error: 'Fill in your name and full address.' });
      if (!b.agree) return res.status(400).json({ error: 'Please agree to the card terms.' });
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || '0.0.0.0';
      // A retry reuses the cardholder made the first time.
      const mine = user.email ? (await stripe(`issuing/cardholders?email=${encodeURIComponent(user.email)}&limit=20`, null, 'GET').catch(() => null))?.data?.find(h => h.metadata?.user === user.id) : null;
      const holder = mine ? await stripe(`issuing/cardholders/${mine.id}`, { phone_number: phone }) : await stripe('issuing/cardholders', {
        type: 'individual', name: `${f.first} ${f.last}`, email: user.email || undefined, phone_number: phone,
        billing: { address: { line1: f.line1, city: f.city, state: f.state, postal_code: f.zip, country: 'US' } },
        individual: { first_name: f.first, last_name: f.last, card_issuing: { user_terms_acceptance: { date: Math.floor(Date.now() / 1000), ip } } },
        metadata: { user: user.id },
      });
      // Cash and money transfers are blocked by Stripe too, on top of our own rules at every tap.
      const card = await createCard({
        cardholder: holder.id, currency: 'usd', type: 'virtual', status: 'active',
        spending_controls: { blocked_categories: ['automated_cash_disburse', 'manual_cash_disburse', 'wires_money_orders', 'betting_casino_gambling'] },
        metadata: { user: user.id },
      });
      await db('wallet_cards', { method: 'POST', body: { user_id: user.id, cardholder: holder.id, card: card.id, last4: card.last4 || '', status: 'active' }, prefer: 'resolution=merge-duplicates,return=minimal' });
      return res.status(200).json({ last4: card.last4 || '', status: 'active' });
    }
  } catch (e) {
    console.error('wallet', e.message);
    return res.status(e.tell ? 400 : 502).json({ error: e.tell ? e.message : 'Something went wrong. Try again.' });
  }
  return res.status(400).json({ error: 'Unknown action' });
}
