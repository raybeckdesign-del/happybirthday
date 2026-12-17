import { cardsOn, cardsLive } from './_cards.js';
import { feeRule } from './_fee.js';
import { stripeOn, stripeLive } from './_stripe.js';
import { stripePayOn } from './_stripepay.js';

// Gives the browser the two PUBLIC Supabase values it needs to sign people in.
// Both are meant to be public; the database rules in supabase/schema.sql protect the data.
export default function handler(req, res) {
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  res.setHeader('Cache-Control', 'no-store');
  if (!url || !anonKey) {
    res.status(500).json({ error: 'Missing SUPABASE_URL or SUPABASE_ANON_KEY in Vercel settings.' });
    return;
  }
  // PayPal's client id is public too; the secret stays in api/pay.js on the server.
  const paypal = process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET && process.env.SUPABASE_SERVICE_KEY
    ? { clientId: process.env.PAYPAL_CLIENT_ID.replace(/\s+/g, ''), live: process.env.PAYPAL_ENV === 'live' } : null;
  // Real brand gift cards need payments set up too, since a card is bought only after someone pays.
  const cards = paypal && cardsOn() ? { live: cardsLive() } : null;
  // The Wevalla card: test purchases work as soon as the server key is in; the real card needs Stripe.
  // Apple Pay, Google Pay and card through Stripe. The publishable key is public by design.
  const stripePay = process.env.SUPABASE_SERVICE_KEY && stripePayOn()
    ? { key: String(process.env.STRIPE_PUBLISHABLE_KEY).trim(), live: stripeLive() } : null;
  const wallet = process.env.SUPABASE_SERVICE_KEY ? { card: stripeOn(), live: stripeLive() } : null;
  res.status(200).json({ url, anonKey, paypal, stripePay, cards, fee: paypal || stripePay ? feeRule() : null, wallet });
}
