// A business's photo from Google Places, for group gift cards.
// GET /api/photo?n=places/<place id>/photos/<photo id>
// The Google key stays here on the server. Photos are cached by Vercel's CDN for a day,
// so each one costs one Google photo request per day at most, however many people look.

const NAME = /^places\/[A-Za-z0-9_-]{10,300}\/photos\/[A-Za-z0-9_-]{10,1000}$/;

export default async function handler(req, res) {
  const n = String(req.query.n || '');
  if (req.method !== 'GET' || !NAME.test(n) || !process.env.GOOGLE_PLACES_API_KEY) return res.status(404).end();
  try {
    const r = await fetch(`https://places.googleapis.com/v1/${n}/media?maxWidthPx=320&maxHeightPx=320&key=${encodeURIComponent(process.env.GOOGLE_PLACES_API_KEY)}`);
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('image/')) {
      res.setHeader('Cache-Control', 'public, s-maxage=3600');
      return res.status(404).end();
    }
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    return res.status(200).send(Buffer.from(await r.arrayBuffer()));
  } catch {
    return res.status(502).end();
  }
}
