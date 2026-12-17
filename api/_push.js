// Phone notifications (Web Push). Files that start with _ are helpers, not web addresses.
// The signing keys (VAPID) are made from SUPABASE_SERVICE_KEY, so there is nothing extra to set up.
// To use your own instead, set VAPID_PRIVATE_KEY (base64url, 32 bytes) in Vercel.
import crypto from 'node:crypto';
import webpush from 'web-push';

const env = name => String(process.env[name] || '').replace(/\s+/g, '');
const b64u = buf => Buffer.from(buf).toString('base64url');

let keys = null;
export function vapid() {
  if (keys) return keys;
  const own = env('VAPID_PRIVATE_KEY'), seed = env('SUPABASE_SERVICE_KEY');
  if (!own && !seed) return null;
  const priv = own ? Buffer.from(own, 'base64url') : crypto.createHmac('sha256', seed).update('happybirthday-vapid-v1').digest();
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(priv);
  keys = { publicKey: b64u(ecdh.getPublicKey()), privateKey: b64u(priv) };
  return keys;
}

function message(n) {
  const who = n.is_group ? `${n.actor_name.split(' ')[0]} and friends` : n.actor_name.split(' ')[0] || 'Someone';
  const them = n.subject_name.split(' ')[0] || 'a friend';
  if (n.kind === 'got') return { title: `🎁 ${who} sent you a gift`, body: 'Open it in Wevalla.', url: '/#wallet' };
  if (n.kind === 'chat') return { title: `💬 ${n.actor_name.split(' ')[0] || 'Someone'} in ${n.subject_name || 'your circle'}`, body: n.preview || 'New message', url: n.circle ? `/#chat-${n.circle}` : '/#circle' };
  if (n.kind === 'circle') return { title: `👋 ${n.actor_name.split(' ')[0] || 'A friend'} invited you to join ${n.subject_name || 'a circle'}`, body: 'Tap to join. Everyone in it sees each other\'s birthdays.', url: '/#home' };
  if (n.kind === 'invited') return { title: `🎈 ${n.actor_name.split(' ')[0] || 'A friend'} invited you to ${them}'s birthday gift`, body: 'Tap to add money. It stays a surprise until it is sent.', url: '/#home' };
  if (n.kind === 'added') return { title: `💸 ${n.actor_name.split(' ')[0] || 'Someone'} added $${n.amount || ''} to ${them}'s birthday gift`, body: 'Tap to see the group gift, or add some too.', url: '/#home' };
  return { title: `🎉 ${who} just gifted ${them}`, body: `${them}'s birthday is coming up. Tap to send something too.`, url: '/#home' };
}

// Send every notification that hasn't gone to phones yet. Safe to run at the same time
// from several places: each notification is claimed once before sending.
export async function flush(db, site) {
  const k = vapid();
  if (!k) return { sent: 0 };
  webpush.setVapidDetails(site || 'mailto:hello@example.com', k.publicKey, k.privateKey);
  const waiting = await db('notifications?pushed=eq.false&select=id&order=id&limit=200');
  if (!waiting.length) return { sent: 0 };
  const ids = waiting.map(n => n.id).join(',');
  const mine = await db(`notifications?pushed=eq.false&id=in.(${ids})&select=*`, { method: 'PATCH', body: { pushed: true } });
  if (!mine.length) return { sent: 0 };
  const users = [...new Set(mine.map(n => n.user_id))].join(',');
  const subs = await db(`push_subs?user_id=in.(${users})&select=endpoint,user_id,p256dh,auth`);
  let sent = 0;
  await Promise.all(mine.flatMap(n => subs.filter(s => s.user_id === n.user_id).map(async s => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(message(n)), { TTL: 86400 });
      sent++;
    } catch (e) {
      // The phone turned notifications off or the app was removed: forget it.
      if (e.statusCode === 404 || e.statusCode === 410) await db(`push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: 'DELETE' }).catch(() => {});
      else console.error('push failed', e.statusCode || '', String(e.body || e.message).slice(0, 200));
    }
  })));
  return { sent };
}
