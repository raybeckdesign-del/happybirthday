// Finds local businesses by zip code with Google Places (New) Text Search.
// The Google key stays here on the server (GOOGLE_PLACES_API_KEY in Vercel settings);
// only signed-in app users can search, so strangers can't spend your Google credit.
// Only local, independent businesses are shown: chains are dropped (api/_chains.js), and so is
// any business with more than 5 locations (api/_branches.js).

import { knownChain, localOnly } from './_chains.js';
import { dropBigChains } from './_branches.js';

// The tiles on Send a gift (QUICK in app.js), as Google searches.
const TYPES = {
  any: 'local businesses',
  coffee: 'coffee shops and tea houses',
  food: 'restaurants',
  drinks: 'bars, breweries and wine bars',
  sweets: 'bakeries, ice cream and dessert shops',
  boutique: 'clothing boutiques and gift shops',
  beauty: 'hair salons, nail salons, spas and barbers',
  outdoors: 'surf shops, bike shops and outdoor stores',
  books: 'bookstores and record stores',
  fun: 'bowling, mini golf, escape rooms and art studios',
};

// A search with only a city or zip runs these together, so the town's whole mix shows up:
// one Google search returns at most 60 places, and "local businesses" alone leaves out most shops.
const MIX = Object.entries(TYPES).filter(([k]) => k !== 'any').map(([, q]) => q);
const FIELDS = 'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.primaryTypeDisplayName,places.businessStatus,places.websiteUri,places.photos,nextPageToken';

// One page (up to 20 places) of a Google text search.
async function googlePage(textQuery, pageToken) {
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': process.env.GOOGLE_PLACES_API_KEY, 'X-Goog-FieldMask': FIELDS },
    body: JSON.stringify({ textQuery, pageSize: 20, languageCode: 'en', ...(pageToken ? { pageToken } : {}) }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error('Places error', r.status, JSON.stringify(data).slice(0, 500));
    throw Object.assign(new Error(String(data?.error?.message || data?.error?.status || r.status).slice(0, 200)), { google: true });
  }
  return { places: (data.places || []).filter((p) => !p.businessStatus || p.businessStatus === 'OPERATIONAL'), next: data.nextPageToken || '' };
}
const shape = (p) => ({
  place_id: p.id,
  name: p.displayName?.text || 'Unnamed business',
  address: p.formattedAddress || '',
  rating: p.rating || null,
  reviews: p.userRatingCount || 0,
  type: p.primaryTypeDisplayName?.text || '',
  website: p.websiteUri || '',
  photo: p.photos?.[0]?.name || '',
});
// "Load more" for the mix: one token holding where each of the searches is up to.
const packTokens = (list) => (list.length ? 'M' + Buffer.from(JSON.stringify(list)).toString('base64url') : null);
function unpackTokens(t) {
  try {
    const list = JSON.parse(Buffer.from(t.slice(1), 'base64url').toString());
    return Array.isArray(list) ? list.filter((x) => Number.isInteger(x?.[0]) && MIX[x[0]] && typeof x[1] === 'string' && x[1].length < 2000) : [];
  } catch { return []; }
}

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
  if (more && !/^[A-Za-z0-9_=-]{10,12000}$/.test(more)) return res.status(400).json({ error: 'Search again to see more.' });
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
    // Only a city or zip: run the mix of searches together and merge them.
    if (zip && !words && type === 'any') {
      const jobs = more ? unpackTokens(more) : MIX.map((_, i) => [i, '']);
      if (!jobs.length) return res.status(400).json({ error: 'Search again to see more.' });
      const results = await Promise.allSettled(jobs.map(([i, tok]) => googlePage(`${MIX[i]} in ${zip}`, tok)));
      const ok = results.map((r, k) => [jobs[k][0], r]).filter(([, r]) => r.status === 'fulfilled');
      if (!ok.length) return res.status(502).json({ error: `Google said: ${results[0].reason?.message || 'search failed'}` });
      // Take turns from each search so the list mixes cafés, shops, restaurants and so on.
      const seen = new Set(), lists = ok.map(([, r]) => r.value.places), all = [];
      for (let n = 0; lists.some((l) => n < l.length); n++) for (const l of lists) if (l[n] && !seen.has(l[n].id)) { seen.add(l[n].id); all.push(shape(l[n])); }
      const lo = localOnly(all), big = await dropBigChains(lo.kept);
      const next = packTokens(ok.filter(([, r]) => r.value.next).map(([i, r]) => [i, r.value.next]));
      return res.status(200).json({ places: big.kept.map(({ website, ...p }) => p), hidden: lo.hidden + big.hidden, next });
    }

    const found = [];
    let pageToken = more;
    // Chains get dropped, so read a second page of results when the first leaves too few.
    for (let page = 0; page < 2; page++) {
      let got;
      try { got = await googlePage(textQuery, pageToken); }
      catch (e) { if (page) break; return res.status(502).json({ error: `Google said: ${e.message}` }); }
      found.push(...got.places);
      pageToken = got.next;
      if (!pageToken || localOnly(found.map((p) => ({ name: p.displayName?.text, website: p.websiteUri }))).kept.length >= 8) break;
    }
    const lo = localOnly(found.map(shape)), big = await dropBigChains(lo.kept);
    res.status(200).json({ places: big.kept.map(({ website, ...p }) => p), hidden: lo.hidden + big.hidden, next: pageToken || null });
  } catch (e) {
    console.error('Places request failed', e);
    res.status(502).json({ error: 'Business search failed. Try again.' });
  }
}
