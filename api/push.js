// Notifications to phones, and scheduled gifts.
//
// POST /api/push {action: "key"}    -> {publicKey}   the key a phone needs to turn notifications on
// POST /api/push {action: "flush"}  -> {sent}        send waiting notifications (the app calls this after a gift)
// GET  /api/push                    (Vercel Cron, every morning) delivers scheduled gifts that are due, then sends.
// Needs SUPABASE_SERVICE_KEY. Optional CRON_SECRET: if set, only Vercel Cron can run the morning job.
import { db, signedInUser } from './_db.js';
import { vapid, flush } from './_push.js';

const site = req => `https://${String(req.headers['x-forwarded-host'] || req.headers.host || 'example.com').split(',')[0]}`;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.SUPABASE_SERVICE_KEY) return res.status(500).json({ error: 'Notifications are not set up yet (SUPABASE_SERVICE_KEY is missing).' });
  try {
    if (req.method === 'GET') {
      const secret = String(process.env.CRON_SECRET || '').trim();
      if (secret && req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Not allowed.' });
      const delivered = await db('rpc/deliver_due_gifts', { method: 'POST', body: {} });
      const { sent } = await flush(db, site(req));
      return res.status(200).json({ delivered, sent });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
    let user; try { user = await signedInUser(req); } catch { user = null; }
    if (!user) return res.status(401).json({ error: 'Sign in first.' });
    const { action } = req.body || {};
    if (action === 'key') return res.status(200).json({ publicKey: vapid()?.publicKey || null });
    if (action === 'flush') return res.status(200).json(await flush(db, site(req)));
    return res.status(400).json({ error: 'Unknown action.' });
  } catch (e) {
    console.error('push', String(e?.message || e).slice(0, 300));
    return res.status(500).json({ error: e.tell ? e.message : 'Could not send notifications.' });
  }
}
