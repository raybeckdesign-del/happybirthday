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
  res.status(200).json({ url, anonKey });
}
