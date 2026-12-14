// Finds local businesses by zip code with Google Places (New) Text Search.
// The Google key stays here on the server (GOOGLE_PLACES_API_KEY in Vercel settings);
// only signed-in app users can search, so strangers can't spend your Google credit.
// Only local, independent businesses are shown: chains are dropped (see api/_chains.js).

import { knownChain, localOnly } from './_chains.js';

const TYPES = {
  any: 'local businesses',
  coffee: 'coffee shops',
  food: 'restaurants',
  drinks: 'bars',
  bakery: 'bakeries',
  shop: 'gift shops',
  books: 'bookstores',
};

async function signedInUser(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const r = await fetch(`${process.env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: auth },
  });
  return r.ok ? r.json() : null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Use GET' });
  if (!process.env.GOOGLE_PLACES_API_KEY) return res.status(500).json({ error: 'Business search is not set up yet (missing GOOGLE_PLACES_API_KEY).' });

  const zip = String(req.query.zip || '').trim().slice(0, 40);
  const type = TYPES[req.query.type] ? req.query.type : 'any';
  const words = String(req.query.q || '').trim().slice(0, 60);
  // "Load more": Google's token for the next 20 results of the same search.
  const more = String(req.query.page || '');
  if (more && !/^[A-Za-z0-9_=-]{10,2000}$/.test(more)) return res.status(400).json({ error: 'Search again to see more.' });
  if (zip && !/^[A-Za-z0-9][A-Za-z0-9 ,.'-]{2,39}$/.test(zip)) return res.status(400).json({ error: 'Enter a zip code or city.' });
  if (!zip && !words) return res.status(400).json({ error: 'Type a business name, or a zip code to see what is nearby.' });

  try {
    if (!(await signedInUser(req))) return res.status(401).json({ error: 'Sign in to search.' });
  } catch {
    return res.status(502).json({ error: 'Could not check your sign-in. Try again.' });
  }

  const textQuery = zip ? `${words || TYPES[type]} in ${zip}` : words;
  // Someone typed a chain's name: say so instead of spending a Google search.
  if (words && knownChain(words)) return res.status(200).json({ places: [], hidden: 0, chain: true });
  try {
    const found = [];
    let pageToken = more;
    // Chains get dropped, so read a second page of results when the first leaves too few.
    for (let page = 0; page < 2; page++) {
      const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': process.env.GOOGLE_PLACES_API_KEY,
          'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.primaryTypeDisplayName,places.businessStatus,places.websiteUri,places.photos,nextPageToken',
        },
        body: JSON.stringify({ textQuery, pageSize: 20, languageCode: 'en', ...(pageToken ? { pageToken } : {}) }),
      });
      const data = await r.json();
      if (!r.ok) {
        if (page) break; // keep what the first page found
        console.error('Places error', r.status, JSON.stringify(data).slice(0, 500));
        const why = String(data?.error?.message || data?.error?.status || r.status).slice(0, 200);
        return res.status(502).json({ error: `Google said: ${why}` });
      }
      found.push(...(data.places || []).filter((p) => !p.businessStatus || p.businessStatus === 'OPERATIONAL'));
      pageToken = data.nextPageToken || '';
      if (!pageToken || localOnly(found.map((p) => ({ name: p.displayName?.text, website: p.websiteUri }))).kept.length >= 8) break;
    }
    const all = found.map((p) => ({
      place_id: p.id,
      name: p.displayName?.text || 'Unnamed business',
      address: p.formattedAddress || '',
      rating: p.rating || null,
      reviews: p.userRatingCount || 0,
      type: p.primaryTypeDisplayName?.text || '',
      website: p.websiteUri || '',
      photo: p.photos?.[0]?.name || '',
    }));
    const { kept, hidden } = localOnly(all);
    res.status(200).json({ places: kept.map(({ website, ...p }) => p), hidden, next: pageToken || null });
  } catch (e) {
    console.error('Places request failed', e);
    res.status(502).json({ error: 'Business search failed. Try again.' });
  }
}
