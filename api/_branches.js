// "More than 5 locations is not a local business."
// Google has no location count, so: search the business's name nationwide and count the results
// that share its website. Each website is checked once and the answer is kept for 180 days
// (table chain_counts, supabase/branches.sql), shared by everyone, so Google is rarely asked twice.
// If anything here fails, places are shown: better a missed chain than a hidden local shop.
import { db } from './_db.js';
import { allowed } from './_chains.js';

export const MAX_LOCATIONS = 5;
const NEW_CHECKS = 20;   // at most this many Google look-ups per search; the rest are checked on later searches
const DAYS = 180;

// "https://www.glidesurf.com/shop" -> "glidesurf.com"; "shop.bnw.co.uk" -> "bnw.co.uk"
export function domainOf(url) {
  try {
    const p = new URL(url).hostname.toLowerCase().replace(/^www\./, '').split('.');
    return p.length > 2 && p.at(-2).length <= 3 && p.at(-1).length === 2 ? p.slice(-3).join('.') : p.slice(-2).join('.');
  } catch { return ''; }
}
// Websites many unrelated businesses share: they say nothing about who owns a shop.
const SHARED = new Set(['facebook.com', 'instagram.com', 'google.com', 'business.site', 'square.site', 'squareup.com', 'wixsite.com', 'wix.com',
  'squarespace.com', 'godaddysites.com', 'yelp.com', 'linktr.ee', 'toasttab.com', 'order.online', 'clover.com', 'weebly.com', 'wordpress.com',
  'myshopify.com', 'shopify.com', 'g.page', 'tiktok.com', 'x.com', 'twitter.com', 'ueniweb.com', 'yolasite.com', 'webflow.io', 'carrd.co',
  'vagaro.com', 'booksy.com', 'glossgenius.com', 'styleseat.com', 'schedulicity.com', 'mindbodyonline.com', 'opentable.com', 'resy.com',
  'doordash.com', 'grubhub.com', 'ubereats.com', 'menufy.com', 'chownow.com', 'slicelife.com', 'beyondmenu.com', 'square.online',
  'site123.me', 'jimdosite.com', 'wordpress.org', 'blogspot.com', 'eventbrite.com', 'etsy.com', 'amazon.com', 'tripadvisor.com']);

async function countLocations(name, domain) {
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': process.env.GOOGLE_PLACES_API_KEY, 'X-Goog-FieldMask': 'places.websiteUri' },
    body: JSON.stringify({ textQuery: name, pageSize: 20, languageCode: 'en' }),
  });
  if (!r.ok) throw new Error('google ' + r.status);
  const d = await r.json();
  return (d.places || []).filter((p) => domainOf(p.websiteUri) === domain).length;
}

// Drops places that belong to a business with more than MAX_LOCATIONS locations.
export async function dropBigChains(places) {
  const doms = new Map();
  for (const p of places) {
    const d = domainOf(p.website);
    if (d && /^[a-z0-9.-]{4,80}$/.test(d) && !SHARED.has(d) && !allowed(p.name) && !doms.has(d)) doms.set(d, p.name);
  }
  if (!doms.size || !process.env.SUPABASE_SERVICE_KEY) return { kept: places, hidden: 0 };
  const count = new Map();
  try {
    const list = [...doms.keys()].map((d) => `"${d}"`).join(',');
    const rows = await db(`chain_counts?select=domain,branches,checked_at&domain=in.(${encodeURIComponent(list)})`);
    const fresh = Date.now() - DAYS * 864e5;
    for (const r of rows || []) if (Date.parse(r.checked_at) > fresh) count.set(r.domain, r.branches);
  } catch (e) { console.error('chain_counts read failed', e.message); return { kept: places, hidden: 0 }; }
  const todo = [...doms].filter(([d]) => !count.has(d)).slice(0, NEW_CHECKS);
  if (todo.length) {
    const got = await Promise.allSettled(todo.map(([d, name]) => countLocations(name, d)));
    const rows = [];
    got.forEach((g, i) => { if (g.status === 'fulfilled') { count.set(todo[i][0], g.value); rows.push({ domain: todo[i][0], branches: g.value, checked_at: new Date().toISOString() }); } });
    if (rows.length) await db('chain_counts', { method: 'POST', body: rows, prefer: 'resolution=merge-duplicates,return=minimal' }).catch((e) => console.error('chain_counts save failed', e.message));
  }
  const kept = places.filter((p) => allowed(p.name) || !((count.get(domainOf(p.website)) || 0) > MAX_LOCATIONS));
  return { kept, hidden: places.length - kept.length };
}
