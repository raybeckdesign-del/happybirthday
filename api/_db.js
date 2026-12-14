// Shared server helpers: who is signed in, and database calls as the server.
// Files that start with _ are helpers, not web addresses.
const env = name => String(process.env[name] || '').replace(/\s+/g, '');

export async function signedInUser(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const r = await fetch(`${process.env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: auth },
  });
  return r.ok ? r.json() : null;
}

// Database calls as the server (bypasses row rules, so every check is done here).
export async function db(path, { method = 'GET', body, prefer } = {}) {
  const key = env('SUPABASE_SERVICE_KEY');
  const headers = { apikey: key, 'Content-Type': 'application/json', Prefer: prefer || 'return=representation' };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`; // older service_role keys
  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/${path}`, { method, headers, body: body && JSON.stringify(body) });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const msg = String(data?.message || data?.msg || '');
    const why = /permission denied/i.test(msg) ? 'The server key works but has no table access yet. Run supabase/server-access.sql in Supabase.'
      : r.status === 401 || r.status === 403 ? `Supabase rejected SUPABASE_SERVICE_KEY (${msg.slice(0, 60) || r.status}). In Vercel, use the Supabase secret key (sb_secret_...) or the service_role key, then redeploy.`
      : /fee_cents/.test(msg) ? 'The service fee column is missing. Run supabase/fees.sql in Supabase.'
      : r.status === 404 ? (path.startsWith('chain_counts') ? 'The chain_counts table is missing. Run supabase/branches.sql in Supabase.' : path.startsWith('gift_cards') ? 'The gift card table is missing. Run supabase/gift-cards.sql in Supabase.' : /^(notifications|push_subs|rpc\/deliver)/.test(path) ? 'Notifications are not set up. Run supabase/notifications.sql in Supabase.' : 'A payments table is missing. Run supabase/payments.sql in Supabase.')
      : `Database error ${r.status}: ${String(data?.message || '').slice(0, 120)}`;
    throw Object.assign(new Error(why), { tell: true });
  }
  return data;
}
