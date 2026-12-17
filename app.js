// Wevalla: a circle where everyone is remembered.
// Plain browser JavaScript. Data lives in Supabase; business search runs through /api/places.
{
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DAY = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const TINTS = ['#e8f0fe','#e8f5ec','#f3f4f6'];
// 'flowers' stays only so flower gifts sent earlier keep their name; it is not offered any more.
const GIFTS = [['coffee','Coffee','$5','#e8f0fe'],['beer','Beer','$8','#f3f4f6'],['cupcake','Cupcake','$6','#e8f0fe'],['flowers','Flowers','$25','#f3f4f6'],['book','A book','$15','#f3f4f6'],['custom','Something else','','#f3f4f6']];
const AMOUNTS = [5, 10, 20, 25, 50];
// Quick picks on the Send screen: [place type, label, usual amount, color]. Tapping one finds those places nearby.
// Kinds of local business, as tiles on Send a gift. Keys match TYPES in api/places.js.
// [key, label, amount the gift starts at (not shown on the tile), color, icon]
const ICONS = {coffee: '<path d="M17 8h1a4 4 0 0 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M6 2v2M10 2v2M14 2v2"/>',food: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',drinks: '<path d="M17 11h1a3 3 0 0 1 0 6h-1"/><path d="M9 12v6M13 12v6"/><path d="M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5Z"/><path d="M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8"/>',sweets: '<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"/><path d="M2 21h20M7 8v3M12 8v3M17 8v3M7 4h.01M12 4h.01M17 4h.01"/>',boutique: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23Z"/>',beauty: '<path d="M9.94 14.06 12 21l2.06-6.94L21 12l-6.94-2.06L12 3l-2.06 6.94L3 12Z"/><path d="M19 3v4M17 5h4"/>',outdoors: '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>',books: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',fun: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2M13 17v2M13 11v2"/>',any: '<path d="M3 9 4.5 4h15L21 9"/><path d="M3 9h18v1a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0Z"/><path d="M5 12.5V20h14v-7.5"/><path d="M10 20v-5h4v5"/>'};
const ico = (k, n = 24) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;
const QUICK = [['coffee', 'Coffee & tea', 5, '#e8f0fe', '☕'], ['food', 'Restaurants', 30, '#f3f4f6', '🍽️'], ['drinks', 'Bars & brews', 15, '#f3f4f6', '🍺'],
  ['sweets', 'Sweets', 8, '#f3f4f6', '🧁'], ['boutique', 'Boutiques', 25, '#f3f4f6', '👗'], ['beauty', 'Beauty & spa', 40, '#f3f4f6', '💅'],
  ['outdoors', 'Outdoors', 30, '#f3f4f6', '🏄'], ['books', 'Books & music', 15, '#f3f4f6', '📚'], ['fun', 'Experiences', 25, '#e8f0fe', '🎳']];
const TABS = ['home', 'circle', 'shop', 'me', 'wallet', 'history', 'notes', 'party'];
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) { return null; } };

const S = {uid: null, email: '', profiles: {}, circles: {}, members: {}, claims: {}, gifts: {}, pots: {}, chips: {}, potsOff: true, friends: {}, friendsOff: true, findQ: '', found: null, pendingAdd: store('hb-add'), pendingFriend: store('hb-friend'), areaOn: false, photoOn: false, photoBase: '', pp: null, payOn: false, loaded: false, tab: 'home', open: null,
  pendingJoin: store('hb-join'), failed: '', circle: null, shopFor: '', compose: null, auth: 'start',
  zip: '', stype: 'any', q: '', places: null, searching: false, searchErr: ''};
let sb = null, potCh = null;
// Brand gift cards (Tremendous) are no longer sold: local businesses only. These keep cards sent earlier working.
Object.assign(S, {notes: [], notesOn: false, push: '', schedOn: false});
Object.assign(S, {tc: null, cardsOn: false, cards: {}, cardAsked: {}});
Object.assign(S, {favsOn: false, favMode: false, pulse: null});
const isCard = g => !!g?.spot?.product;
const AREA = /^[A-Za-z0-9][A-Za-z0-9 ,.'-]{2,39}$/;
// A real place: a 5-digit zip (or ZIP+4), or a town name with letters. A 3-digit phone area code is not enough.
const areaOk = a => AREA.test(a) && (/^\d{5}(-\d{4})?$/.test(a) || /[A-Za-z]{2}/.test(a));
const AREA_MSG = 'Enter your 5-digit zip code or your town and state, like 30301 or Atlanta, GA. Not a phone area code.';
const slug = n => (n.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 14) || 'friend');

/* ---------- helpers ---------- */
const tint = id => TINTS[[...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
const nm = uid => uid === S.uid ? 'You' : (S.profiles[uid]?.name || 'Someone');
const first = uid => uid === S.uid ? 'You' : nm(uid).split(' ')[0];
const ini = uid => (S.profiles[uid]?.name || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
// Only show photos stored in this app's own photo folder.
const photo = uid => { const u = S.profiles[uid]?.avatar; return u && S.photoBase && u.startsWith(S.photoBase) ? u : ''; };
const av = (uid, size) => `<div class="av" style="background:${uid === S.uid ? 'var(--sun)' : tint(uid)}${size ? `;width:${size}px;height:${size}px;font-size:${Math.round(size / 3)}px` : ''}" aria-hidden="true">${photo(uid) ? `<img src="${esc(photo(uid))}" alt="" loading="lazy">` : esc(ini(uid))}</div>`;
function nextB(md) {
  if (!md) return null;
  const [m, d] = md.split('-').map(Number);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  let y = t.getFullYear(), dt = new Date(y, m - 1, d);
  if (dt < t) { y++; dt = new Date(y, m - 1, d); }
  return {dt, year: y, days: Math.round((dt - t) / 864e5)};
}
function when(n) {
  const md = `${MON[n.dt.getMonth()]} ${n.dt.getDate()}`;
  return n.days === 0 ? 'Today' : n.days === 1 ? 'Tomorrow' : n.days < 7 ? DAY[n.dt.getDay()] : n.days < 14 ? `${DAY[n.dt.getDay()].slice(0, 3)}, ${md}` : md;
}
const friendIds = () => Object.values(S.friends).filter(f => f.status === 'accepted' && S.profiles[f.uid]).map(f => f.uid);
const placeName = cid => cid === 'friends' ? 'friends' : (S.circles[cid]?.name || 'your') + ' circle';
const myCircles = () => Object.values(S.members).filter(m => m.uid === S.uid && S.circles[m.circle]).sort((a, b) => a.at - b.at).map(m => m.circle);
function people(cid) {
  const mine = new Set(cid ? [cid] : myCircles()), out = {};
  const add = (uid, circle) => {
    if (uid === S.uid || out[uid]) return;
    const n = nextB(S.profiles[uid]?.birthday); if (!n) return;
    out[uid] = {uid, circle, n, claim: S.claims[uid + '_' + n.year]};
  };
  for (const m of Object.values(S.members)) if (mine.has(m.circle)) add(m.uid, m.circle);
  if (!cid || cid === 'friends') for (const uid of friendIds()) add(uid, 'friends');
  return Object.values(out).sort((a, b) => a.n.days - b.n.days);
}
const giftLabel = g => g.kind === 'custom' || g.kind === 'local' ? (g.label || 'A gift') : (GIFTS.find(x => x[0] === g.kind)?.[1] || 'A gift');
const byTime = (a, b) => a.at - b.at;
const chainOf = id => Object.values(S.gifts).filter(g => g.chain === id).sort(byTime);
// Every chain you're in, oldest gift first. A gift someone sent after receiving one
// continues that chain, even if it was saved as a new chain.
function allChains() {
  const by = {};
  Object.values(S.gifts).filter(g => !g.pot).forEach(g => (by[g.chain] ||= []).push(g));
  const list = Object.values(by).map(c => c.sort(byTime)).sort((a, b) => a[0].at - b[0].at);
  const out = [];
  for (const c of list) {
    const host = out.find(o => o.at(-1).to === c[0].from && o.at(-1).at <= c[0].at);
    if (host) host.push(...c); else out.push(c);
  }
  return out.filter(c => c.some(g => g.from === S.uid || g.to === S.uid));
}
const waitingChain = () => allChains().find(c => c.at(-1).to === S.uid);

function chainLine(gs, next) {
  if (!gs.length) return '';
  const ids = [gs[0].from, ...gs.map(g => g.to)];
  return `<div class="chain">${ids.map((u, i) => `${i ? '<i aria-hidden="true">→</i>' : ''}<span class="p${u === S.uid ? ' me' : ''}">${esc(first(u))}</span>`).join('')}${next ? '<i aria-hidden="true">→</i><span class="p" style="border:1.5px dashed #d1d5db;background:transparent">Next</span>' : ''}</div>`;
}
function flash(t) { const f = $('#flash'); f.innerHTML = `<div class="flash">${esc(t)}</div>`; clearTimeout(flash.t); flash.t = setTimeout(() => f.innerHTML = '', 3500); }
const giftIcon = (size, c) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8c-2-4-6-4-6-1.5S9 8 12 8zm0 0c2-4 6-4 6-1.5S15 8 12 8z"/></svg>`;
const logo = (n = 52) => `<img src="logo.png" alt="" width="${n}" height="${n}" style="flex:none;border-radius:${Math.round(n / 4.3)}px">`;
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const chipsOf = pid => Object.values(S.chips).filter(c => c.pot === pid).sort(byTime);
const potTotal = pid => chipsOf(pid).reduce((a, c) => a + c.amount, 0);
const givers = g => { const cs = g.pot ? chipsOf(g.pot) : []; return cs.length ? [g.from, ...cs.map(c => c.uid).filter(u => u !== g.from)] : [g.from]; };
const names = uids => { const n = uids.map(first); return n.length < 2 ? n[0] || 'Someone' : n.slice(0, -1).join(', ') + ' and ' + n.at(-1); };
const fmtCode = c => String(c || '').match(/.{1,4}/g)?.join(' ') || '';
const openPots = () => Object.values(S.pots).filter(p => !p.gift && p.to !== S.uid && S.profiles[p.to]).sort(byTime);
// Phones open their own share menu (Messages, WhatsApp…); computers copy the link instead.
const canShare = () => typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches;
async function shareLink(text, url) {
  if (canShare()) {
    try { await navigator.share({title: 'Wevalla', text, url}); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); flash('Link copied. Paste it in a text to your friend.'); }
  catch (_) { flash('Send this link: ' + url); }
}
const inviteLink = code => `${location.origin}/#join-${code}`;

/* ---------- data ---------- */
async function load() {
  if (!sb || !S.uid) return;
  const [p, c, m, cl, g] = await Promise.all([
    sb.from('profiles').select('*'),
    sb.from('circles').select('id,name,code,created_by,created_at'),
    sb.from('members').select('circle_id,user_id,created_at'),
    sb.from('claims').select('target,year,by_user'),
    sb.from('gifts').select('*').order('created_at', {ascending: false}).limit(1000),
  ]);
  const err = [p, c, m, cl, g].find(r => r.error);
  if (err) { console.error(err.error); if (!S.loaded) { S.failed = 'The app could not load its data. If you just set it up, check that supabase/schema.sql was run. Then reload. (' + (err.error.message || err.error.code || 'unknown error') + ')'; render(); } return; }
  S.profiles = Object.fromEntries(p.data.map(r => [r.id, r]));
  S.circles = Object.fromEntries(c.data.map(r => [r.id, r]));
  S.members = Object.fromEntries(m.data.map(r => [r.circle_id + '_' + r.user_id, {circle: r.circle_id, uid: r.user_id, at: Date.parse(r.created_at)}]));
  S.claims = Object.fromEntries(cl.data.map(r => [r.target + '_' + r.year, {target: r.target, year: r.year, by: r.by_user}]));
  S.gifts = Object.fromEntries(g.data.map(r => [r.id, {id: r.id, from: r.from_user, to: r.to_user, kind: r.kind, label: r.label, note: r.note, amount: r.amount, spot: r.spot, chain: r.chain, thanked: r.thanked, code: r.code || '', pot: r.pot || null, paid: !!r.paid_at, at: Date.parse(r.created_at), due: r.deliver_at ? Date.parse(r.deliver_at) : 0}]));
  const [pt, ch] = await Promise.all([sb.from('pots').select('*'), sb.from('chips').select('*')]);
  S.potsOff = !!(pt.error || ch.error);
  if (!S.potsOff) {
    S.pots = Object.fromEntries(pt.data.map(r => [r.id, {id: r.id, to: r.to_user, by: r.created_by, spot: r.spot, goal: r.goal, note: r.note, gift: r.gift, open: r.open_to || 'friends', at: Date.parse(r.created_at)}]));
    S.chips = Object.fromEntries(ch.data.map(r => [r.pot + '_' + r.user_id, {pot: r.pot, uid: r.user_id, amount: r.amount, note: r.note, paid: !!r.paid_at, at: Date.parse(r.created_at)}]));
  }
  // Group gifts can be open to everyone or invite only (supabase/pot-open.sql).
  S.potOpenOn = !S.potsOff && !(await sb.from('pots').select('open_to').limit(1)).error;
  const iv = S.potsOff ? {error: true} : await sb.from('pot_invites').select('pot,user_id,invited_by');
  S.invitesOn = !iv.error;
  // Circle invites from friends (supabase/circle-invites.sql).
  const civ = await sb.from('circle_invites').select('*');
  S.circleInvOn = !civ.error; S.circleInvites = civ.error ? [] : civ.data || [];
  // Circle chat, group photo and name (supabase/circle-chat.sql).
  const cm = await sb.from('circle_messages').select('*').order('id', {ascending: false}).limit(400);
  S.chatOn = !cm.error;
  S.msgs = {};
  if (S.chatOn) for (const r of [...(cm.data || [])].reverse()) (S.msgs[r.circle] ||= []).push(r);
  const mu = S.chatOn ? await sb.from('members').select('circle_id,muted').eq('user_id', S.uid) : {error: true};
  S.muteOn = !mu.error; S.muted = new Set(mu.error ? [] : (mu.data || []).filter(r => r.muted).map(r => r.circle_id));
  if (S.chatOn) { const cp = await sb.from('circles').select('id,photo'); for (const r of cp.data || []) if (S.circles[r.id]) S.circles[r.id].photo = r.photo; }
  S.invites = {};
  if (S.invitesOn) for (const r of iv.data || []) (S.invites[r.pot] ||= {})[r.user_id] = r.invited_by;
  S.areaOn = !(await sb.from('profiles').select('area').limit(1)).error;
  S.photoOn = !(await sb.from('profiles').select('avatar').limit(1)).error;
  S.favsOn = !(await sb.from('profiles').select('favorites').limit(1)).error;
  S.bdayLockOn = !(await sb.from('profiles').select('birthday_set_at').limit(1)).error;
  S.payOn = !!(S.pp || S.sp) && !(await sb.from('gifts').select('paid_at').limit(1)).error;
  S.schedOn = !(await sb.from('gifts').select('deliver_at').limit(1)).error;
  const nt = await sb.from('notifications').select('*').order('created_at', {ascending: false}).limit(50);
  S.notesOn = !nt.error;
  if (S.notesOn) S.notes = nt.data;
  const bl = await sb.from('balances').select('*').order('created_at');
  S.balOn = !bl.error;
  if (S.balOn) {
    S.balances = bl.data || [];
    const [ca, wc] = await Promise.all([sb.from('card_auths').select('*').order('created_at', {ascending: false}).limit(50), sb.from('wallet_cards').select('last4,status,card')]);
    S.cardUse = ca.error ? [] : ca.data || [];
    // S.holder: set up with the card company (once per person). Each gift then has its own card (balances.card).
    S.holder = wc.error ? null : (wc.data || [])[0] || null;
  }
  if (S.notesOn && !S.pushChecked) { S.pushChecked = true; checkPush(); }
  if (S.tc && S.payOn) {
    const gc = await sb.from('gift_cards').select('gift,status,link');
    S.cardsOn = !gc.error;
    if (S.cardsOn) S.cards = Object.fromEntries(gc.data.map(r => [r.gift, {status: r.status, link: r.link}]));
  }
  const fr = await sb.rpc('my_friends');
  S.friendsOff = !!fr.error;
  if (!S.friendsOff) S.friends = Object.fromEntries((fr.data || []).map(r => [r.other, {uid: r.other, name: r.name, username: r.username, status: r.status, incoming: r.incoming}]));
  if (!potCh && !(S.potsOff && S.friendsOff && !S.notesOn)) {
    potCh = sb.channel('hb-more');
    for (const table of [...(S.potsOff ? [] : ['pots', 'chips']), ...(S.friendsOff ? [] : ['friendships']), ...(S.cardsOn ? ['gift_cards'] : []), ...(S.balOn ? ['balances', 'card_auths', 'wallet_cards'] : [])]) potCh.on('postgres_changes', {event: '*', schema: 'public', table}, soon);
    if (S.chatOn) potCh.on('postgres_changes', {event: 'INSERT', schema: 'public', table: 'circle_messages'}, p => gotMsg(p.new)).on('postgres_changes', {event: 'DELETE', schema: 'public', table: 'circle_messages'}, p => { const id = p.old?.id; if (!id) return; for (const k in S.msgs) S.msgs[k] = S.msgs[k].filter(m => m.id !== id); render(); });
    if (S.notesOn) potCh.on('postgres_changes', {event: 'INSERT', schema: 'public', table: 'notifications'}, p => { if (p.new?.user_id === S.uid && !S.notes.some(n => n.id === p.new.id)) { S.notes = [p.new, ...S.notes]; if (p.new.kind !== 'chat') flash(noteText(p.new)); render(); if (p.new.kind === 'invited' || p.new.kind === 'circle') soon(); } });
    potCh.subscribe();
  }
  S.loaded = true;
  const bd = myBday(); if (bd && bd.today && S.profiles[S.uid]?.name && !store('hb-party-' + bd.year)) { store('hb-party-' + bd.year, '1'); S.tab = 'party'; S.open = null; history.replaceState(null, '', '#party'); }
  if (!S.friendsOff && S.profiles[S.uid] && !S.myLink) { const lk = await sb.rpc('my_link'); S.myLink = lk.error ? null : lk.data; }
  if (S.pendingFriend && S.profiles[S.uid] && !S.friendsOff) await useLink(S.pendingFriend);
  if (S.pendingAdd && S.profiles[S.uid] && !S.friendsOff) await addByLink(S.pendingAdd);
  if (S.pendingJoin && S.profiles[S.uid]) await joinCode(S.pendingJoin);
  render();
}
let reloadT;
const soon = () => { clearTimeout(reloadT); reloadT = setTimeout(load, 300); };
async function act(promise, okMsg) {
  const r = await promise;
  if (r.error) { console.error(r.error); flash('That did not save. Please try again.'); return null; }
  if (okMsg) flash(okMsg);
  await load();
  return r;
}
async function useLink(code) {
  S.pendingFriend = null; store('hb-friend', null);
  if (location.hash.startsWith('#friend-')) history.replaceState(null, '', '#home');
  const r = await sb.rpc('use_link', {link: code});
  if (r.error) { console.error(r.error); flash('That friend link did not work. Ask them to send it again.'); return; }
  if (!r.data) { flash('That link is your own, or it has expired.'); return; }
  flash(`You and ${r.data.split(' ')[0]} are now friends.`);
  await load();
}
async function addByLink(name) {
  S.pendingAdd = null; store('hb-add', null);
  if (location.hash.startsWith('#add-')) history.replaceState(null, '', '#circle');
  const r = await sb.rpc('search_people', {q: name});
  const p = (r.data || []).find(x => x.username === name.toLowerCase());
  if (!p) { flash(`Nobody has the username @${name}.`); return; }
  await befriend(p.id, p.name);
}
async function befriend(id, name) {
  const r = await sb.rpc('add_friend', {target: id});
  if (r.error) { console.error(r.error); flash('That did not work. Please try again.'); return; }
  const fn = (name || 'them').split(' ')[0];
  flash(r.data === 'accepted' ? `You and ${fn} are now friends.` : r.data === 'requested' ? `Friend request sent to ${fn}.` : r.data === 'pending' ? `Your request to ${fn} is waiting.` : `You and ${fn} are already friends.`);
  await load(); if (S.found) await findPeople();
}
async function findPeople() {
  if (S.findQ.length < 2) { S.found = null; render(); return; }
  const r = await sb.rpc('search_people', {q: S.findQ});
  S.found = r.error ? [] : r.data; render();
}
async function joinCode(code) {
  S.pendingJoin = null; store('hb-join', null);
  if (location.hash.startsWith('#join-')) history.replaceState(null, '', '#circle');
  const r = await sb.rpc('join_circle', {invite: code});
  if (r.error) { flash('Could not join that circle. Try again.'); return; }
  if (!r.data) { flash('No circle has that code. Check it and try again.'); return; }
  S.circle = r.data; S.tab = 'circle';
  await load();
  flash(`Welcome to ${S.circles[r.data]?.name || 'the circle'}.`);
}

/* ---------- views ---------- */
function vSignIn() {
  return `<div class="stack"><div class="row" style="gap:10px">${logo()}<div><p class="mute" style="margin:0">Welcome to</p><h1>Wevalla</h1></div></div>
  <div class="hero"><p class="tag" style="color:#eef4ff">A circle where everyone is remembered</p><h2 style="font-size:22px">Gift the people you love at local shops, and pass kindness on.</h2><p class="sub">Someone thinks of you, you pass it on, and the chain keeps growing.</p></div>
  ${S.auth === 'sent' ? `<div class="card stack" style="gap:8px"><h2>Check your email</h2><p class="mute" style="margin:0;font-size:15px">We sent a sign-in link to <b>${esc(S.email)}</b>. Open it on this device to continue.</p><button class="btn ghost s" style="align-self:flex-start" data-act="restart">Use a different email</button></div>`
  : `<form class="stack" data-form="signin"><div><label for="em">Your email</label><input id="em" name="email" type="email" required autocomplete="email" inputmode="email" value="${esc(S.email)}"></div>
    <button class="btn">Send me a sign-in link</button><p class="mute" style="margin:0">No password. We email you a link each time you sign in on a new device.</p></form>`}
  ${S.pendingJoin ? `<p class="mute">After you sign in, you'll join the circle with code <b>${esc(S.pendingJoin)}</b>.</p>` : ''}
  ${S.pendingAdd ? `<p class="mute">After you sign in, you'll be friends with <b>@${esc(S.pendingAdd)}</b>.</p>` : ''}
  ${S.pendingFriend ? `<p class="mute">After you sign in, you'll be friends with the person who sent you this link.</p>` : ''}</div>`;
}
// A saved birthday can be fixed for 24 hours, then it's locked (supabase/birthday-lock.sql).
const bdayLocked = p => !!(S.bdayLockOn && p?.birthday && p.birthday_set_at && Date.now() - Date.parse(p.birthday_set_at) > 864e5);
function profileForm(p, intro) {
  const [m, d] = (p.birthday || '-').split('-'), locked = bdayLocked(p);
  return `<form class="stack" data-form="profile">
    <div><label for="pn">Your name</label><input id="pn" name="name" required maxlength="40" autocomplete="name" value="${esc(p.name || '')}"></div>
    ${S.friendsOff ? '' : `<div><label for="pu">Username</label><input id="pu" name="username" maxlength="20" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="${intro ? 'Leave blank and we pick one' : 'yourname'}" value="${esc(p.username || '')}"><p class="mute" style="margin:6px 0 0">Friends find you by @username. Letters, numbers, _ and . only.</p></div>`}
    ${S.areaOn ? `<div><label for="pa">Your city or zip code</label><input id="pa" name="area" required maxlength="40" autocomplete="postal-code" placeholder="Atlanta, GA or 30301" value="${esc(p.area || '')}"><p class="mute" style="margin:6px 0 0">Required. So friends can find gift spots near you.</p></div>` : ''}
    ${locked ? `<div><label>Your birthday</label><div class="row" style="gap:10px;padding:12px 14px;border-radius:12px;background:var(--soft);font-size:16px"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5f6672" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><b style="font-weight:600;flex:1">${esc(MON[+m - 1])} ${+d}</b><span class="mute" style="font-size:13px">Locked</span></div><p class="mute" style="margin:6px 0 0">Birthdays can't be changed once saved, so it stays fair for everyone. Only people in your circles see it.</p></div>` : `<div><label>Your birthday</label><div class="two">
      <select name="m" aria-label="Birthday month" required><option value="">Month</option>${MON.map((x, i) => { const v = String(i + 1).padStart(2, '0'); return `<option value="${v}"${m === v ? ' selected' : ''}>${x}</option>`; }).join('')}</select>
      <select name="d" aria-label="Birthday day" required><option value="">Day</option>${Array.from({length: 31}, (_, i) => { const v = String(i + 1).padStart(2, '0'); return `<option value="${v}"${d === v ? ' selected' : ''}>${i + 1}</option>`; }).join('')}</select>
    </div><p class="mute" style="margin:6px 0 0">${S.bdayLockOn ? (p.birthday && p.birthday_set_at ? 'You can fix a mistake until tomorrow, then it locks for good. ' : 'Double-check it: after a day it can\'t be changed. ') : ''}Only people in your circles see it. No year needed.</p></div>`}
    <button class="btn">${intro ? 'Join Wevalla' : 'Save'}</button></form>`;
}
function vNeedArea() {
  return `<div class="stack"><div class="row" style="gap:10px">${logo()}<div><p class="mute" style="margin:0">One more thing</p><h1>Where do you live?</h1></div></div>
  <p class="mute" style="margin:0;font-size:15px">Your friends use this to find gift spots near you. You need it to keep going.</p>
  <form class="stack" data-form="area"><div><label for="na">Your city or zip code</label><input id="na" name="area" required maxlength="40" autocomplete="postal-code" placeholder="Atlanta, GA or 30301" value="${esc(S.profiles[S.uid]?.area || '')}"><p class="mute" style="margin:6px 0 0">A 5-digit zip code or your town and state.</p></div>
  <button class="btn">Continue</button></form></div>`;
}
function vOnboard() {
  return `<div class="stack"><div class="row" style="gap:10px">${logo()}<div><p class="mute" style="margin:0">Almost there</p><h1>Wevalla</h1></div></div>
  <p class="mute" style="margin:0;font-size:15px">Tell your circle who you are and when to celebrate you.</p>${profileForm({}, true)}</div>`;
}
/* ---------- notifications ---------- */
const fn = s => String(s || '').split(' ')[0] || 'Someone';
function noteText(n) {
  const who = n.is_group ? `${fn(n.actor_name)} and friends` : fn(n.actor_name);
  if (n.kind === 'got') return `${who} sent you a gift 🎁`;
  if (n.kind === 'chat') return `💬 ${fn(n.actor_name)} in ${n.subject_name || 'your circle'}: ${n.preview || ''}`;
  if (n.kind === 'circle') return `${fn(n.actor_name)} invited you to join ${n.subject_name || 'a circle'} 👋`;
  if (n.kind === 'invited') return `${fn(n.actor_name)} invited you to add to ${fn(n.subject_name)}'s group gift 🎈`;
  if (n.kind === 'added') return `${fn(n.actor_name)} added $${n.amount || ''} to ${fn(n.subject_name)}'s group gift 💸`;
  const b = n.subject && nextB(S.profiles[n.subject]?.birthday);
  return `${who} just gifted ${fn(n.subject_name)}${!b || b.days > 14 ? '' : b.days === 0 ? ' · it\'s their birthday today' : b.days === 1 ? ' · their birthday is tomorrow' : ` · their birthday is ${when(b)}`} 🎉`;
}
const unread = () => S.notes.filter(n => !n.read_at).length;
const pushable = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
async function pushApi(body) {
  const {data: {session}} = await sb.auth.getSession();
  const r = await fetch('/api/push', {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token || '')}, body: JSON.stringify(body)});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Notifications are not working right now.');
  return j;
}
// Send waiting notifications to phones right away (after a gift goes out).
const pushNow = () => { if (S.notesOn) pushApi({action: 'flush'}).catch(() => {}); };
async function savePushSub(sub) {
  const j = sub.toJSON();
  await sb.from('push_subs').upsert({endpoint: j.endpoint, user_id: S.uid, p256dh: j.keys.p256dh, auth: j.keys.auth}, {onConflict: 'endpoint'});
}
// Is this phone already set up? Keep its subscription saved and up to date.
async function checkPush() {
  if (!pushable()) { S.push = 'unsupported'; return; }
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    if (Notification.permission === 'denied') { S.push = 'blocked'; render(); return; }
    const sub = await reg.pushManager.getSubscription();
    if (sub && Notification.permission === 'granted') { await savePushSub(sub); S.push = 'on'; } else S.push = 'off';
  } catch (_) { S.push = 'off'; }
  render();
}
async function turnOnPush() {
  try {
    if (await Notification.requestPermission() !== 'granted') { S.push = 'blocked'; render(); return; }
    const reg = await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
    const {publicKey} = await pushApi({action: 'key'});
    if (!publicKey) throw new Error('Phone notifications are not set up on the server yet.');
    const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    let sub = await reg.pushManager.getSubscription();
    if (sub) await sub.unsubscribe();
    sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: key});
    await savePushSub(sub);
    S.push = 'on'; flash('Notifications are on.');
  } catch (e) { flash(e.message || 'Could not turn on notifications.'); }
  render();
}
function pushCard() {
  if (S.push === 'on' || !S.notesOn) return '';
  const body = S.push === 'unsupported'
    ? (isIOS() ? 'On iPhone: tap the Share button, then <b>Add to Home Screen</b>. Open Wevalla from your Home Screen, then come back here to turn notifications on.' : 'This browser can\'t show notifications. Try Chrome or Safari, or add the app to your Home Screen.')
    : S.push === 'blocked' ? 'Notifications are blocked for this app. Turn them on in your phone or browser settings, then come back.'
    : 'Get a notification when you get a gift, or when someone in your circle does.';
  return `<div class="card stack" style="gap:10px;background:#e8f0fe"><b style="font-weight:600">Turn on notifications</b><p style="margin:0;font-size:14px">${body}</p>${S.push === 'off' ? `<button class="btn" data-act="pushon">Turn on notifications</button>` : ''}</div>`;
}
function vNotes() {
  if (S.notes.some(n => !n.read_at)) setTimeout(markRead, 1200);
  return `<div class="stack">${header()}<a href="#me" class="btn line s" style="align-self:flex-start;border-color:#d1d5db;color:var(--ink);display:inline-grid;place-items:center;text-decoration:none">‹ Menu</a><h1>Notifications</h1>
  ${pushCard()}
  ${S.notes.length ? `<div class="list">${S.notes.map(n => `<button data-act="note" data-id="${esc(n.id)}" style="all:unset;cursor:pointer;display:flex;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid var(--line)">${n.kind === 'chat' ? (S.profiles[n.actor] ? av(n.actor) : `<span class="av">💬</span>`) : n.subject && S.profiles[n.subject] ? av(n.kind === 'got' ? n.actor : n.subject) : `<span class="av">🎁</span>`}<span style="flex:1;min-width:0"><span style="display:block;font-size:15px;${n.read_at ? '' : 'font-weight:600'}">${esc(noteText(n))}</span><span class="mute" style="font-size:12px">${esc(ago(n.created_at))}</span></span>${n.read_at ? '' : '<span aria-label="new" style="width:9px;height:9px;border-radius:50%;background:var(--vio)"></span>'}</button>`).join('')}</div>`
    : `<p class="mute">Nothing yet. When someone in your circle gets a gift, you'll see it here.</p>`}</div>`;
}
function ago(t) {
  const m = Math.round((Date.now() - Date.parse(t)) / 6e4);
  return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : m < 2880 ? 'Yesterday' : new Date(t).toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
}
async function markRead() {
  if (!S.notes.some(n => !n.read_at) || S.marking) return;
  S.marking = true;
  const r = await sb.rpc('mark_notifications_read');
  if (!r.error) { const now = new Date().toISOString(); S.notes = S.notes.map(n => ({...n, read_at: n.read_at || now})); }
  S.marking = false; render();
}
/* ---------- scheduled gifts ---------- */
const scheduled = () => Object.values(S.gifts).filter(g => g.from === S.uid && g.due > Date.now()).sort((a, b) => a.due - b.due);
const dayLabel = t => { const d = new Date(t); return `${MON[d.getMonth()]} ${d.getDate()}`; };
// Their next birthday, as the moment a scheduled gift appears (morning, US time).
// True when a moment is within a week of someone's birthday: then a gift is a birthday gift.
function nearBday(uid, t) {
  const [m, d] = String(S.profiles[uid]?.birthday || '').split('-').map(Number); if (!m || !d) return false;
  const y = new Date(t).getFullYear();
  return [y - 1, y, y + 1].some(yr => Math.abs(new Date(yr, m - 1, d, 12).getTime() - t) < 7.5 * 864e5);
}
function birthdayAt(uid) {
  const n = nextB(S.profiles[uid]?.birthday); if (!n) return null;
  const d = n.dt; return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T12:00:00Z`;
}

/* ---------- local favorites, birthdays, community ---------- */
const favsOf = uid => S.favsOn && Array.isArray(S.profiles[uid]?.favorites) ? S.profiles[uid].favorites.filter(f => f && f.name).slice(0, 5) : [];
const spotOf = p => ({name: p.name, address: p.address || '', ...(p.place_id ? {place_id: p.place_id} : {}), ...(p.type ? {type: p.type} : {}), ...(p.photo ? {photo: p.photo} : {})});
const sameSpot = (a, b) => a.place_id && b.place_id ? a.place_id === b.place_id : a.name === b.name && a.address === b.address;
const heart = (n = 16, c = 'currentColor') => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="${c}" aria-hidden="true" style="flex:none"><path d="M12 21s-7.5-4.6-9.6-9.4C.9 8.1 3 4.5 6.6 4.5c2.1 0 3.6 1.2 4.4 2.5h2c.8-1.3 2.3-2.5 4.4-2.5 3.6 0 5.7 3.6 4.2 7.1C19.5 16.4 12 21 12 21z"/></svg>`;
const spotThumb = (sp, n = 44) => { const img = potPhoto(sp); return `<div style="width:${n}px;height:${n}px;flex:none;border-radius:12px;overflow:hidden;background:#e8f0fe;display:grid;place-items:center">${img ? `<img src="${esc(img)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover" onerror="this.remove()">` : ico('any', Math.round(n / 2))}</div>`; };
const town = sp => { const parts = String(sp?.address || '').split(',').map(x => x.trim()); return parts.length >= 3 ? parts[parts.length - 3] : ''; };
async function saveFavs(list, msg) {
  const r = await sb.from('profiles').update({favorites: list}).eq('id', S.uid);
  if (r.error) { console.error(r.error); flash('Could not save. Try again.'); return false; }
  S.profiles[S.uid] = {...S.profiles[S.uid], favorites: list}; flash(msg); render(); return true;
}
function startFavs() {
  const area = String(S.profiles[S.uid]?.area || '').trim();
  Object.assign(S, {favMode: true, wantGroup: false, shopFor: '', q: '', stype: 'any', zip: area, places: null, searchErr: ''});
  S.searchSeq = (S.searchSeq || 0) + 1; S.searching = false;
  go('shop'); scrollTo(0, 0); if (area) searchPlaces();
}
// Your most recent birthday (today counts) and whether it is today.
function myBday() {
  const md = S.profiles[S.uid]?.birthday, n = nextB(md); if (!n) return null;
  if (n.days === 0) return {today: true, dt: n.dt, year: n.year, since: 0};
  const [m, d] = md.split('-').map(Number), dt = new Date(n.year - 1, m - 1, d), t = new Date(); t.setHours(0, 0, 0, 0);
  return {today: false, dt, year: n.year - 1, since: Math.round((t - dt) / 864e5)};
}
// Gifts that arrived for your latest birthday (from a month before it).
function bdayGifts() {
  const b = myBday(); if (!b) return [];
  const from = b.dt.getTime() - 30 * 864e5;
  return Object.values(S.gifts).filter(g => g.to === S.uid && g.at >= from && (!g.due || g.due <= Date.now())).sort(byTime);
}
function partyCard() {
  const b = myBday(); if (!b || b.since > 3) return '';
  const gs = bdayGifts(), who = new Set(gs.flatMap(givers)), shops = new Set(gs.filter(g => g.spot?.name).map(g => g.spot.place_id || g.spot.name));
  return `<button class="hero" data-act="party" style="all:unset;cursor:pointer;box-sizing:border-box;background:var(--vio);color:#fff;border-radius:24px;padding:20px;display:flex;flex-direction:column;gap:6px">
    <p class="tag" style="color:#eef4ff;margin:0">${b.today ? 'Today is your day' : 'Your birthday'}</p>
    <h2 style="font-size:24px;color:#fff">🎉 Happy birthday, ${esc(fn(S.profiles[S.uid].name))}!</h2>
    <p class="sub" style="font-size:14px">${gs.length ? `${who.size} ${who.size === 1 ? 'person' : 'people'} celebrated you${shops.size ? ` at ${shops.size} local ${shops.size === 1 ? 'shop' : 'shops'}` : ''}.` : 'Your people are celebrating you.'} Tap to see your celebration ›</p></button>`;
}
function vParty() {
  const me = S.profiles[S.uid], gs = bdayGifts(), b = myBday();
  const who = new Set(gs.flatMap(givers)), shops = new Set(gs.filter(g => g.spot?.name).map(g => g.spot.place_id || g.spot.name));
  const total = gs.reduce((a, g) => a + (g.kind === 'local' ? g.amount || 0 : 0), 0);
  const colors = ['#2563eb', '#60a5fa', '#facc15', '#34d399', '#f472b6', '#a78bfa'];
  const confetti = Array.from({length: 46}, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${colors[i % colors.length]};animation-delay:${((i * 13) % 20) / 10}s;animation-duration:${3 + ((i * 7) % 20) / 10}s;transform:rotate(${i * 29}deg)"></i>`).join('');
  const row = g => { const sp = g.spot, from = names(givers(g));
    return `<button data-act="open" data-id="${esc(g.id)}" style="all:unset;cursor:pointer;box-sizing:border-box;width:100%;display:flex;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid var(--line)">${sp?.name ? spotThumb(sp) : `<div style="width:44px;height:44px;flex:none;border-radius:12px;background:#e8f0fe;display:grid;place-items:center">${giftIcon(22, '#2563eb')}</div>`}
      <span style="flex:1;min-width:0"><b style="display:block;font-weight:600;font-size:15px">${sp?.name && g.kind === 'local' ? `$${g.amount} at ${esc(sp.name)}` : esc(giftLabel(g))}</b><span class="mute" style="font-size:13px">from ${esc(from)}</span>${g.note ? `<span style="display:block;font-size:13px;margin-top:2px">“${esc(g.note)}”</span>` : ''}</span></button>`; };
  return `<div class="stack"><div class="confetti" aria-hidden="true">${confetti}</div>
  <button class="btn line s" style="align-self:flex-start;border-color:#d1d5db;color:var(--ink)" data-act="home">Back</button>
  <div style="text-align:center;padding:8px 0 4px"><div style="font-size:56px;line-height:1" aria-hidden="true">🎂</div>
    <h1 style="margin-top:10px">Happy birthday, ${esc(fn(me.name))}!</h1>
    <p style="margin:6px 0 0;font:700 17px 'Bricolage Grotesque',Inter,sans-serif;color:var(--vio)">Your community celebrated you.</p>
    ${b && !b.today ? `<p class="mute" style="margin:4px 0 0;font-size:13px">${MON[b.dt.getMonth()]} ${b.dt.getDate()}</p>` : ''}</div>
  ${gs.length ? `<div class="three" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center">
      <div class="card" style="padding:12px 6px"><b style="display:block;font-size:24px">${who.size}</b><span class="mute" style="font-size:12px">${who.size === 1 ? 'friend' : 'friends'}</span></div>
      <div class="card" style="padding:12px 6px"><b style="display:block;font-size:24px">${shops.size}</b><span class="mute" style="font-size:12px">local ${shops.size === 1 ? 'shop' : 'shops'}</span></div>
      <div class="card" style="padding:12px 6px"><b style="display:block;font-size:24px;color:#15803d">$${total}</b><span class="mute" style="font-size:12px">to spend</span></div></div>
    <div>${gs.map(row).join('')}</div>`
    : `<div class="card" style="text-align:center"><p style="margin:0">Your people's gifts show up here as they arrive.</p></div>`}
  <a class="btn" href="#wallet" style="display:grid;place-items:center;text-decoration:none">See my gifts</a>
  ${gs.length ? `<button class="btn line" data-act="send">Pass it on: celebrate someone</button>` : ''}
  <p class="mute" style="margin:0;text-align:center;font-size:13px">Every gift here is spent at a local business.</p></div>`;
}
// Hidden with its ✕: only for that birthday. The person stays in "Birthdays coming up".
const bdayHidden = p => (store('hb-hide-bday') || '').split(',').includes(p.uid + '_' + p.n.year);
// The next birthday, front and center: their favorite local spots and who's already in.
function bdayCard(p) {
  const uid = p.uid, n = p.n, f = esc(first(uid)), favs = favsOf(uid), c = p.claim;
  const head = n.days === 0 ? `It's ${f}'s birthday today!` : n.days === 1 ? `${f}'s birthday is tomorrow` : `${f}'s birthday is in ${n.days} days`;
  const pot = S.potsOff ? null : Object.values(S.pots).find(x => x.to === uid && !x.gift);
  const pc = pot ? chipsOf(pot.id).length : 0;
  return `<div class="hero" id="bday" style="position:relative"><button data-act="hidebday" data-id="${esc(uid + '_' + n.year)}" aria-label="Hide ${f}'s birthday card" title="Hide" style="all:unset;cursor:pointer;position:absolute;top:10px;right:10px;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;color:#fff;font-size:18px">✕</button><p class="tag" style="color:#eef4ff;margin:0;padding-right:36px">🎂 Next birthday</p>
    <div class="row">${av(uid, 52)}<div style="min-width:0"><h2 style="font-size:21px;color:#fff">${head}</h2><p class="sub">${esc(when(n))} · ${p.circle === 'friends' ? 'Your friend' : esc(placeName(p.circle))}</p></div></div>
    ${favs.length ? `<div><p style="margin:0 0 8px;font-size:13px;color:#eef4ff;display:flex;gap:6px;align-items:center">${heart(14, '#eef4ff')} ${f}'s local favorites</p><div style="display:flex;gap:8px;overflow-x:auto;padding-bottom:2px">${favs.map((s, i) => `<button data-act="treatfav" data-id="${esc(uid)}|${i}" style="all:unset;cursor:pointer;flex:none;display:flex;align-items:center;gap:8px;background:#fff;color:#111827;border-radius:14px;padding:6px 12px 6px 6px;font-size:14px;font-weight:600;max-width:220px">${spotThumb(s, 32)}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.name)}</span></button>`).join('')}</div></div>`
      : `<p class="sub" style="margin:0">${f} hasn't picked local favorites yet. Treat them at a spot you know they love.</p>`}
    ${pot ? `<button data-act="seepot" data-id="${esc(pot.id)}" style="all:unset;cursor:pointer;background:rgb(255 255 255/.16);border-radius:14px;padding:10px 12px;font-size:14px">🎁 ${pc ? `${pc} ${pc === 1 ? 'friend is' : 'friends are'} in on` : 'There is'} a group gift at <b>${esc(pot.spot?.name || 'a local spot')}</b> · $${potTotal(pot.id)} ›</button>` : ''}
    ${c ? `<p style="margin:0;font-size:14px;color:#fff">✓ ${c.by === S.uid ? "You're treating them" : `${esc(first(c.by))} is treating them`}</p>` : ''}
    <div class="${c ? '' : 'two'}"><button class="btn w" data-act="shopfor" data-id="${esc(uid)}" style="${c ? 'width:100%' : ''}">Celebrate ${f}</button>${c ? '' : `<button class="btn o" data-act="claim" data-id="${esc(uid)}">I'll treat them</button>`}</div></div>`;
}
function favNudge() {
  if (!S.favsOn || favsOf(S.uid).length || store('hb-fav-later')) return '';
  return `<div class="card row" style="gap:12px;background:#fff;border:1px solid var(--line)">${heart(26, '#2563eb')}<span style="flex:1;font-size:14px"><b style="display:block;font-weight:600">Pick your local favorites</b>So your people know where to treat you on your birthday.</span><span class="stack" style="gap:6px"><button class="btn s" data-act="favmode">Pick</button><button class="btn ghost s" data-act="favlater">Not now</button></span></div>`;
}
function header() {
  // The logo on the left (it goes Home), the menu (your profile, gifts, settings and notifications) on the right.
  const n = S.notesOn ? unread() : 0, on = S.tab === 'me' || S.tab === 'notes' || S.tab === 'wallet' || S.tab === 'history';
  const btn = 'width:44px;height:44px;border-radius:50%;display:grid;place-items:center;text-decoration:none;position:relative;flex:none';
  const svg = d => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  return `<div style="display:grid;grid-template-columns:1fr 44px;align-items:center;gap:8px">
    <a href="#home" aria-label="Wevalla, go to Home" style="justify-self:start;display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit;min-width:0"><img src="wordmark.png" alt="wevalla" width="129" height="36" style="display:block;height:36px;width:auto"></a>
    <a href="#me" aria-label="Menu: your profile, settings and notifications${n ? ', ' + n + ' new' : ''}" style="${btn};background:${on ? 'var(--soft)' : 'transparent'}">${svg('<path d="M4 6h16M4 12h16M4 18h16"/>')}${n ? `<span aria-hidden="true" style="position:absolute;top:4px;right:4px;min-width:18px;height:18px;padding:0 5px;box-sizing:border-box;border-radius:9px;background:#dc2626;color:#fff;font-size:11px;font-weight:700;line-height:18px;text-align:center;border:2px solid #fff">${n > 9 ? '9+' : n}</span>` : ''}</a></div>`;
}
function vHome() {
  const ps = people(), circles = myCircles();
  const fresh = Object.values(S.gifts).filter(g => g.to === S.uid && !g.thanked).sort(byTime);
  let h = `<div class="stack">${header()}<p style="margin:2px 0 0;text-align:center;font:700 min(14px,3.5vw)/1.35 'Bricolage Grotesque',Inter,sans-serif;color:var(--ink);white-space:nowrap" id="locals">No corporate chains. No online giants. Locals Only.</p>`;
  h += partyCard();
  if (!S.friendsOff) h += `<div class="stack" style="gap:10px">${findForm(true)}${foundList()}</div>`;
  if (fresh.length) h += `<button class="card row" data-act="open" data-id="${esc(fresh[0].id)}" style="border:0;background:var(--sun);color:#111827;text-align:left;cursor:pointer;font:inherit">${giftIcon(28, '#111827')}
    <span style="flex:1"><b style="display:block;font-weight:600">${esc(names(givers(fresh[0])))} thought of you</b><span style="font-size:13px">${fresh.length > 1 ? `${fresh.length} gifts are waiting.` : 'A gift is waiting.'} Tap to open.</span></span></button>`;
  const turn = !fresh.length && waitingChain();
  if (turn && onHome('turn')) h += turnCard(turn, true);
  const asks = Object.values(S.friends).filter(f => f.status === 'pending' && f.incoming);
  if (asks.length && onHome('asks')) h += asksCard(asks, true);
  h += circleInvCard();
  if (!circles.length && !friendIds().length) return h + `<div class="hero"><p class="tag" style="color:#eef4ff">Start here</p><h2 style="font-size:22px">Your circle is empty</h2><p class="sub">Find friends by name, start a circle for your family or team, or join one with a code someone sent you.</p><a class="btn w" href="#circle" style="display:grid;place-items:center;text-decoration:none">Find friends or start a circle</a></div></div>`;
  const bp = ps.find(p => p.n.days <= 30 && !bdayHidden(p));
  if (bp) h += bdayCard(bp);
  h += favNudge();
  const pots = S.potsOff ? [] : openPots();
  if (pots.length && onHome('pots')) h += potsCard(pots, true);
  if (S.areaOn && !S.profiles[S.uid]?.area) h += `<a href="#me" class="card row" style="text-decoration:none;color:inherit;background:#f3f4f6"><span style="flex:1"><b style="display:block;font-weight:600">Add your city or zip code</b><span style="font-size:13px">So friends can find gift spots near you.</span></span><span aria-hidden="true" style="font-size:20px">›</span></a>`;
  const owe = S.payOn ? toPay() : [];
  const sch = scheduled();
  if (sch.length && onHome('sched')) h += schedCard(sch, true);
  if (S.push === 'off' && !store('hb-push-later')) h += `<div class="card row" style="gap:12px;background:#e8f0fe"><span style="flex:1;font-size:14px"><b style="display:block;font-weight:600">Never miss a moment</b>Get a notification when someone in your circle gets a gift.</span><span class="stack" style="gap:6px"><button class="btn s" data-act="pushon">Turn on</button><button class="btn ghost s" data-act="pushlater">Not now</button></span></div>`;
  if (owe.length && onHome('topay')) h += toPayCard(owe, true);
  h += `<div><h2 style="margin-bottom:4px">Birthdays coming up</h2>${ps.length ? `<div class="list">${ps.slice(0, 8).map(rowP).join('')}</div>` : `<p class="mute">No one yet. <a href="#circle">Find friends</a></p>`}</div>`;
  return h + `</div>`;
}
function rowP(p) {
  const c = p.claim;
  const right = c ? (c.by === S.uid ? (scheduled().some(g => g.to === p.uid) ? `<span class="chip">Scheduled 🎁</span>` : `<button class="chip" style="cursor:pointer" data-act="unclaim" data-id="${esc(p.uid)}" title="Tap to undo">You're on it</button>`) : `<span class="chip">${esc(first(c.by))} has it</span>`)
    : `<button class="btn line s" data-act="claim" data-id="${esc(p.uid)}">I'll treat them</button>`;
  return `<div class="row"><button data-act="shopfor" data-id="${esc(p.uid)}" aria-label="Send ${esc(nm(p.uid))} a gift" style="all:unset;cursor:pointer;flex:1;display:flex;align-items:center;gap:12px;min-width:0">${av(p.uid)}<span style="min-width:0"><b style="display:block;font-weight:600;font-size:15px">${esc(nm(p.uid))}</b><span class="mute" style="font-size:12px">${esc(when(p.n))}${p.n.days < 7 && p.n.days > 1 ? ' · in ' + p.n.days + ' days' : ''}</span></span></button>${right}</div>`;
}
function vGift(g) {
  const from = givers(g), cs = g.pot ? chipsOf(g.pot) : [], mine = g.to === S.uid;
  const others = people().filter(p => !from.includes(p.uid)), gs = allChains().find(c => c.includes(g)) || chainOf(g.chain), next = others.find(p => !p.claim) || others[0];
  let h = `<div class="stack"><button class="btn line s" style="align-self:flex-start;border-color:#d1d5db;color:var(--ink)" data-act="close">Back</button>
  <div class="card" style="background:#e8f0fe;border-radius:24px;padding:22px;display:flex;flex-direction:column;gap:10px"><p class="tag" style="color:#1e40af">From ${esc(from.length > 1 ? names(from) : nm(g.from))}</p><h1 style="font-size:26px">${esc(giftLabel(g))}</h1>${g.note ? `<p style="margin:0;font-size:15px;line-height:1.45">“${esc(g.note)}”</p>` : ''}
  ${g.spot?.address && !isCard(g) ? `<p style="margin:0;font-size:13px">Spend it at ${esc(g.spot.name)}, ${esc(g.spot.address)}</p>` : ''}
  ${cs.length > 1 ? `<div style="border-radius:14px;background:#fff;padding:4px 12px">${cs.map(c => `<div class="row" style="padding:8px 0;font-size:13px;gap:8px"><b style="font-weight:600">${esc(first(c.uid))}</b><span style="flex:1;color:#4b5563">${c.note ? '“' + esc(c.note) + '”' : ''}</span><span>$${c.amount}</span></div>`).join('')}</div>` : ''}
  ${mine && g.code && !isCard(g) ? `<div style="border-radius:14px;background:#111827;color:#fff;padding:12px;display:flex;justify-content:space-between;gap:8px;align-items:center"><span style="font-size:12px;color:#d1d5db">Gift code</span><b style="font:600 16px/1 ui-monospace,Menlo,monospace;letter-spacing:.08em">${esc(fmtCode(g.code))}</b></div>` : ''}
  <div style="border-radius:14px;background:#fff;padding:12px;font-size:13px;display:flex;justify-content:space-between;gap:8px"><span>${g.due > Date.now() ? `Arrives ${esc(dayLabel(g.due))}` : `Sent ${esc(new Date(g.due || g.at).toLocaleDateString())}`}</span><span style="font-weight:600">${isCard(g) ? 'A gift card' : 'A promise'} from ${esc(names(from))}</span></div></div>${mine && isCard(g) && S.cardsOn ? cardBox(g) : ''}`;
  if (g.to !== S.uid) return h + `</div>`;
  if (!g.thanked) return h + `<button class="btn dark" data-act="thank" data-id="${esc(g.id)}">Say thank you to ${esc(names(from))}</button></div>`;
  h += `<div style="border-radius:24px;border:1.5px solid var(--vio);padding:20px;display:flex;flex-direction:column;gap:14px"><p class="mute" style="margin:0;font-size:13px">Thanks sent. This gift is part of a chain:</p>${chainLine(gs, !!next)}`;
  if (next) h += `<h2 style="font-size:20px">Pass it on?</h2><p class="mute" style="margin:0;font-size:14px">${next.n.days > 30 ? `Brighten ${esc(first(next.uid))}'s day with a little something from a local shop.` : next.claim ? `Think of ${esc(first(next.uid))}, whose birthday is ${esc(when(next.n))}.` : `${esc(first(next.uid))}'s birthday is ${esc(when(next.n))}, and nobody in your ${esc(placeName(next.circle))} has it covered yet.`}</p>
    <button class="btn" data-act="send" data-id="${esc(next.uid)}" data-chain="${esc(gs[0]?.chain || g.chain)}">Pass it on to ${esc(first(next.uid))}</button>`;
  else h += `<p class="mute" style="margin:0">Invite more people to your circle to pass it on.</p>`;
  return h + `<button class="btn ghost" data-act="close">Maybe later, and that's okay</button></div></div>`;
}
function findForm(home) {
  return `<form class="row" data-form="find" style="gap:8px"><input name="q" type="search" class="search" placeholder="${home ? 'Search friends' : 'Name or @username'}" aria-label="Find people by name or username" maxlength="40" autocomplete="off" value="${esc(S.findQ)}" style="flex:1">${S.found ? `<button type="button" class="btn ghost s" data-act="clearfind" aria-label="Clear search" style="padding:0 10px">✕</button>` : ''}<button class="btn">Search</button></form>`;
}
function foundList() {
  if (!S.found) return '';
  if (!S.found.length) return `<p class="mute" style="margin:0">Nobody found. Try their full name or @username, or send them your link from the Circle tab.</p>`;
  const btn = u => { const f = S.friends[u.id];
    if (f?.status === 'accepted') return `<button class="btn line s" data-act="shopfor" data-id="${esc(u.id)}">Send gift</button>`;
    if (f && !f.incoming) return `<span class="chip">Requested</span>`;
    return `<button class="btn s" data-act="befriend" data-id="${esc(u.id)}" data-name="${esc(u.name)}">${f ? 'Accept' : 'Add'}</button>`; };
  return `<div class="list">${S.found.map(u => `<div class="row">${av(u.id)}<div style="flex:1;min-width:0"><b style="display:block;font-weight:600;font-size:15px">${esc(u.name)}</b><span class="mute" style="font-size:12px">${u.username ? '@' + esc(u.username) : ''}</span></div>${btn(u)}</div>`).join('')}</div>`;
}
function vFind() {
  if (S.friendsOff) return '';
  const me = S.profiles[S.uid], link = me?.username ? `${location.origin}/#add-${me.username}` : '';
  const asks = Object.values(S.friends).filter(f => f.status === 'pending' && f.incoming), sent = Object.values(S.friends).filter(f => f.status === 'pending' && !f.incoming);
  return `<div class="stack" style="gap:10px"><h2>Find friends</h2>
  ${findForm()}
  ${foundList()}
  ${asks.length ? `<div class="list">${asks.map(f => `<div class="row"><div style="flex:1"><b style="display:block;font-weight:600;font-size:15px">${esc(f.name)}</b><span class="mute" style="font-size:12px">wants to be friends</span></div><button class="btn s" data-act="befriend" data-id="${esc(f.uid)}">Accept</button><button class="btn ghost s" data-act="unfriend" data-id="${esc(f.uid)}">Decline</button></div>`).join('')}</div>` : ''}
  ${sent.length ? `<p class="mute" style="margin:0;font-size:13px">Waiting on: ${sent.map(f => esc(f.name.split(' ')[0])).join(', ')}</p>` : ''}
  ${link ? `<div class="row" style="border:1.5px dashed #d1d5db;border-radius:18px;padding:14px 16px;gap:12px"><div style="flex:1;min-width:0"><p style="margin:0;font-weight:600;font-size:14px">Invite friends to Wevalla</p><p class="mute" style="margin:2px 0 0;font-size:12px">Send them a link. When they open it, you're friends right away.</p><p class="mute" style="margin:4px 0 0;font-size:12px">Already on Wevalla? They can search <b style="color:var(--ink)">@${esc(me.username)}</b>.</p></div><button class="btn dark s" data-act="copyadd" style="display:inline-flex;align-items:center;gap:6px;flex:none"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/></svg>${canShare() ? 'Invite' : 'Copy link'}</button></div>`
    : `<a href="#me" class="mute" style="font-size:13px">Pick a username so friends can find you</a>`}</div>`;
}
/* ---------- circle chat, group photo and name ---------- */
const circlePic = c => c?.photo && S.photoBase && c.photo.startsWith(S.photoBase) ? c.photo : '';
const circleIni = n => (String(n || '').trim().split(/\s+/).slice(0, 2).map(w => [...w][0] || '').join('') || '?').toUpperCase();
const circleAv = (c, size) => `<span aria-hidden="true" style="width:${size}px;height:${size}px;flex:none;border-radius:${Math.round(size * .32)}px;overflow:hidden;background:${tint(c.id)};color:var(--ink);display:grid;place-items:center;font:700 ${Math.round(size * .38)}px/1 'Bricolage Grotesque',sans-serif">${circlePic(c) ? `<img src="${esc(circlePic(c))}" alt="" style="width:100%;height:100%;object-fit:cover;display:block">` : esc(circleIni(c.name))}</span>`;
const seenKey = id => 'hb-seen-' + id;
const chatUnread = id => { const seen = +(store(seenKey(id)) || 0); return (S.msgs?.[id] || []).filter(m => m.id > seen && m.user_id !== S.uid).length; };
const clock = t => new Date(t).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
function chatWhen(t) {
  const d = new Date(t), today = new Date(), y = new Date(Date.now() - 864e5);
  const day = d.toDateString() === today.toDateString() ? 'Today' : d.toDateString() === y.toDateString() ? 'Yesterday' : d.toLocaleDateString([], {weekday: 'short', month: 'short', day: 'numeric'});
  return `${day} ${clock(t)}`;
}
function gotMsg(m) {
  if (!m?.circle || !S.msgs) return;
  const list = S.msgs[m.circle] ||= [];
  if (list.some(x => x.id === m.id)) return;
  list.push(m); list.sort((a, b) => a.id - b.id);
  const here = S.tab === 'circle' && S.circle === m.circle && !S.open;
  if (!here && m.user_id !== S.uid && S.circles[m.circle]) flash(`${first(m.user_id)} in ${S.circles[m.circle].name}: ${m.body.length > 60 ? m.body.slice(0, 57) + '…' : m.body}`);
  render();
}
function openChat(cid) {
  if (!S.circles[cid]) { go('circle'); return; }
  S.circle = cid; S.open = null; S.toChat = true; go('circle');
}
// Seeing a circle's chat clears its chat notifications.
function readChatNotes(cid) {
  const un = (S.notes || []).filter(n => n.kind === 'chat' && n.circle === cid && !n.read_at);
  if (!un.length) return;
  const now = new Date().toISOString(); un.forEach(n => { n.read_at = now; });
  sb.rpc('read_circle_notes', {c: cid}).then(r => { if (r.error) console.error(r.error); });
  setTimeout(render, 0);
}
function chatBox(c) {
  const ms = S.msgs[c.id] || [];
  if (S.notesOn) readChatNotes(c.id);
  if (ms.length) store(seenKey(c.id), String(ms[ms.length - 1].id));
  let prev = null, out = '';
  for (const m of ms) {
    const mine = m.user_id === S.uid, gap = !prev || Date.parse(m.created_at) - Date.parse(prev.created_at) > 36e5 || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
    const showName = !mine && (gap || prev.user_id !== m.user_id), sel = S.msgSel === m.id;
    if (gap) out += `<p class="mute" style="margin:8px 0 2px;text-align:center;font-size:11px">${esc(chatWhen(m.created_at))}</p>`;
    const bubble = 'max-width:78%;border-radius:18px;padding:8px 12px;font-size:15px;line-height:1.35;white-space:pre-wrap;overflow-wrap:anywhere;';
    out += mine
      ? `<div style="display:flex;flex-direction:column;align-items:flex-end;gap:2px;margin-top:${!prev || prev.user_id !== m.user_id ? 6 : 0}px"><button type="button" data-act="msgsel" data-id="${m.id}" aria-label="Your message, sent ${esc(clock(m.created_at))}" style="all:unset;cursor:pointer;${bubble}border-bottom-right-radius:5px;background:var(--vio);color:#fff">${esc(m.body)}</button>${sel ? `<span style="font-size:12px" class="mute">${esc(clock(m.created_at))} · <button type="button" data-act="msgdel" data-id="${m.id}" style="all:unset;cursor:pointer;color:#b91c1c;font-weight:600">Delete</button></span>` : ''}</div>`
      : `<div style="display:flex;gap:8px;align-items:flex-end;margin-top:${showName ? 6 : 0}px">${showName ? av(m.user_id, 28) : '<span style="width:28px;flex:none"></span>'}<div style="display:flex;flex-direction:column;max-width:78%;min-width:0">${showName ? `<span class="mute" style="font-size:11px;margin:0 0 2px 6px">${esc(nm(m.user_id).split(' ')[0] || 'Someone')}</span>` : ''}<div title="${esc(clock(m.created_at))}" style="${bubble}max-width:none;border-bottom-left-radius:5px;background:#f1f2f4;color:var(--ink)">${esc(m.body)}</div></div></div>`;
    prev = m;
  }
  return `<div class="card stack" style="gap:10px;padding:14px;background:#fff;border:1px solid var(--line)">
    <div class="row" style="gap:8px"><div style="flex:1;min-width:0"><b style="display:block;font:700 17px/1.2 'Bricolage Grotesque',sans-serif">Group chat</b><span class="mute" style="font-size:12px">Only people in ${esc(c.name)} see this</span></div>${S.muteOn ? `<button type="button" class="btn ghost s" data-act="mutechat" data-id="${esc(c.id)}" aria-pressed="${S.muted.has(c.id)}" style="flex:none;font-size:13px">${S.muted.has(c.id) ? '🔕 Muted' : '🔔 Mute'}</button>` : ''}</div>
    <div id="chatlog" data-c="${esc(c.id)}" style="display:flex;flex-direction:column;gap:3px;max-height:420px;overflow-y:auto;overscroll-behavior:contain;padding:2px">${out || '<p class="mute" style="margin:18px 0;text-align:center;font-size:14px">No messages yet. Say hi 👋</p>'}</div>
    <form class="row" data-form="chat" style="gap:8px"><input type="hidden" name="circle" value="${esc(c.id)}"><input id="chatin" name="body" maxlength="500" autocomplete="off" enterkeyhint="send" placeholder="Message ${esc(c.name)}" aria-label="Message ${esc(c.name)}" style="flex:1;min-width:0;border-radius:999px"><button class="btn s">Send</button></form>
  </div>`;
}
function circleHead(c, mem, soonN) {
  const edit = S.circleEdit === c.id;
  return `<div class="row" style="gap:14px">${S.chatOn ? `<button type="button" data-act="circleedit" data-id="${esc(c.id)}" aria-label="Change the group photo or name" style="all:unset;cursor:pointer;position:relative">${circleAv(c, 64)}<span aria-hidden="true" style="position:absolute;right:-4px;bottom:-4px;width:24px;height:24px;border-radius:50%;background:var(--vio);color:#fff;display:grid;place-items:center;border:2px solid #fff"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></span></button>` : circleAv(c, 64)}
    <div style="flex:1;min-width:0"><b style="display:block;font:700 22px/1.2 'Bricolage Grotesque',sans-serif;overflow-wrap:anywhere">${esc(c.name)}</b><span class="mute" style="font-size:13px">${mem.length} ${mem.length === 1 ? 'person' : 'people'} · ${soonN} ${soonN === 1 ? 'birthday' : 'birthdays'} in the next month</span></div></div>
  ${edit ? `<form class="card stack" data-form="circleedit" style="gap:10px;background:#f9fafb"><input type="hidden" name="circle" value="${esc(c.id)}">
    <div><label for="cen">Group name</label><input id="cen" name="name" required maxlength="32" value="${esc(c.name)}" placeholder="The Fun Bunch 🍕"></div>
    <div class="row" style="gap:8px;flex-wrap:wrap"><label for="cphoto" class="btn line s" style="border-color:#d1d5db;color:var(--ink);cursor:pointer;display:inline-grid;place-items:center">${circlePic(c) ? 'Change group photo' : 'Add a group photo'}</label><input id="cphoto" data-id="${esc(c.id)}" type="file" accept="image/*" hidden>${circlePic(c) ? `<button type="button" class="btn ghost s" data-act="cnophoto" data-id="${esc(c.id)}">Remove photo</button>` : ''}</div>
    <p class="mute" style="margin:0;font-size:12px">Like a group text: anyone in the circle can change the name and photo, and everyone sees it.</p>
    <div class="row" style="gap:8px"><button class="btn s">Save name</button><button type="button" class="btn ghost s" data-act="circleedit" data-id="${esc(c.id)}">Done</button></div></form>` : ''}`;
}
async function uploadCirclePhoto(cid, file) {
  const c = S.circles[cid]; if (!c || !file) return;
  if (!/^image\//.test(file.type)) { flash('Choose a photo.'); return; }
  flash('Uploading the group photo…');
  let blob;
  try { blob = await squarePhoto(file); } catch (_) { flash('That photo could not be opened. Try a JPG or PNG.'); return; }
  const path = `${S.uid}/circle-${Date.now()}.jpg`, old = c.photo;
  const up = await sb.storage.from('avatars').upload(path, blob, {contentType: 'image/jpeg', upsert: false});
  if (up.error) { console.error(up.error); flash('The photo did not upload. Please try again.'); return; }
  const url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;
  const r = await sb.rpc('update_circle', {c: cid, new_name: c.name, new_photo: url});
  if (r.error) { console.error(r.error); flash('The photo did not save. Please try again.'); removePhotoFile(url); return; }
  if (old && old.startsWith(S.photoBase + S.uid + '/')) removePhotoFile(old);
  c.photo = url; flash('New group photo!'); await load();
}
function vCircle() {
  const mine = myCircles(), fids = friendIds(), tabs = [...(fids.length ? ['friends'] : []), ...mine];
  if (!S.circle || !tabs.includes(S.circle)) S.circle = tabs[0] || null;
  let h = `<div class="stack">${header()}<h1>Friends &amp; circles</h1>${vFind()}`;
  if (tabs.length) {
    const ps = people(S.circle), soonN = ps.filter(p => p.n.days <= 31).length;
    h += `<div class="pills">${tabs.map(id => `<button class="pill" aria-pressed="${id === S.circle}" data-act="circle" data-id="${esc(id)}">${id === 'friends' ? `Friends · ${fids.length}` : `<span style="display:inline-flex;align-items:center;gap:7px">${S.chatOn && circlePic(S.circles[id]) ? `<img src="${esc(circlePic(S.circles[id]))}" alt="" style="width:22px;height:22px;border-radius:7px;object-fit:cover;margin-left:-6px">` : ''}${esc(S.circles[id].name)}${S.chatOn && id !== S.circle && chatUnread(id) ? `<span style="min-width:18px;height:18px;padding:0 5px;box-sizing:border-box;border-radius:9px;background:#ef4444;color:#fff;font-size:11px;line-height:18px;text-align:center" aria-label="${chatUnread(id)} new messages">${chatUnread(id)}</span>` : ''}</span>`}</button>`).join('')}</div>`;
    if (S.circle === 'friends') {
      h += `<p class="mute" style="margin:0;font-size:14px">${fids.length} ${fids.length === 1 ? 'friend' : 'friends'} · ${soonN} ${soonN === 1 ? 'birthday' : 'birthdays'} in the next month</p>
      ${ps.length ? `<div class="list">${ps.map(rowP).join('')}</div>` : ''}
      <details><summary>Remove a friend</summary><div class="list">${fids.map(u => `<div class="row"><span style="flex:1">${esc(nm(u))}</span><button class="btn ghost s" data-act="unfriend" data-id="${esc(u)}">Remove</button></div>`).join('')}</div></details>`;
    } else {
      const c = S.circles[S.circle], mem = Object.values(S.members).filter(m => m.circle === S.circle);
      h += `${circleHead(c, mem, soonN)}
      ${ps.length ? `<div class="list">${ps.map(rowP).join('')}</div>` : `<p class="mute" style="margin:0;font-size:14px">Nobody else is here yet. Invite people below.</p>`}
      ${S.chatOn ? chatBox(c) : ''}
      <div class="stack" style="gap:10px;border:1.5px dashed #d1d5db;border-radius:18px;padding:14px 16px"><div><p style="margin:0;font-weight:600;font-size:14px">Add people to ${esc(c.name)}</p><p class="mute" style="margin:2px 0 0;font-size:12px">${S.circleInvOn ? 'Pick friends already on Wevalla, or send a link to anyone else.' : 'Send a link to anyone you want in the circle.'}</p></div><div class="row" style="gap:8px;flex-wrap:wrap">${S.circleInvOn ? `<button class="btn s" data-act="circleinvite" data-id="${esc(c.id)}">Add friends</button>` : ''}<button class="btn dark s" data-act="copy" data-id="${esc(c.code)}" style="display:inline-flex;align-items:center;gap:6px"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/></svg>${canShare() ? 'Send a link' : 'Copy link'}</button></div><p class="mute" style="margin:0;font-size:11px">Or they can tap Join a circle and enter <b style="letter-spacing:.08em;color:var(--ink)">${esc(c.code)}</b>.</p>${(() => { const pend = (S.circleInvites || []).filter(i => i.circle === c.id && i.user_id !== S.uid); return pend.length ? `<p class="mute" style="margin:0;font-size:12px">Invited, waiting: ${esc(names(pend.map(i => i.user_id)))}</p>` : ''; })()}</div>

      ${c.created_by === S.uid ? `<button class="btn ghost s" style="align-self:flex-start;color:#b91c1c" data-act="delcircle" data-id="${esc(c.id)}">Delete this circle</button>` : `<button class="btn ghost s" style="align-self:flex-start" data-act="leavecircle" data-id="${esc(c.id)}">Leave this circle</button>`}`;
    }
  }
  h += `<h2>Circles</h2><p class="mute" style="margin:0;font-size:14px">A circle is a family, friend group or team. Everyone in it sees each other's birthdays and can gift each other any time.</p>
  <div class="gifts"><button class="gift" aria-pressed="${S.circleAct === 'join'}" data-act="circleact" data-id="join"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;margin-bottom:6px"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/></svg>Join a circle<small>With a code</small></button><button class="gift" aria-pressed="${S.circleAct === 'start'}" data-act="circleact" data-id="start"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;margin-bottom:6px"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>Start a circle<small>For your group</small></button>${S.potsOff ? '' : `<button class="gift" data-act="groupgift"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block;margin-bottom:6px"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8c-2-4-6-4-6-1.5S9 8 12 8zm0 0c2-4 6-4 6-1.5S15 8 12 8z"/></svg>Group gift<small>Friends add money</small></button>`}</div>
  ${S.circleAct === 'join' ? `<form class="card stack" data-form="join" style="gap:10px"><h2>Join a circle</h2><div><label for="jc">Invite code</label><input id="jc" name="code" required maxlength="8" autocomplete="off" style="text-transform:uppercase"></div><button class="btn">Join</button></form>` : ''}
  ${S.circleAct === 'start' ? `<form class="card stack" data-form="circle" style="gap:10px"><h2>Start a circle</h2><div><label for="cn">Circle name</label><input id="cn" name="name" required maxlength="32" placeholder="Family, Friends, Work…"></div><button class="btn">Start circle</button></form>` : ''}</div>`;
  return h;
}
// Group gift card: the shop's photo, the running total, who added what. No goal: people add what they like.
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const potPhoto = s => /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(s?.photo || '') ? `/api/photo?n=${encodeURIComponent(s.photo)}` : '';
const personIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5f6672" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="10" r="3.2"/><path d="M6.2 18.4c1.3-2.2 3.4-3.4 5.8-3.4s4.5 1.2 5.8 3.4"/></svg>';
function vPot(p) {
  const total = potTotal(p.id), cs = chipsOf(p.id), me = S.chips[p.id + '_' + S.uid];
  const n = cs.length, b = nextB(S.profiles[p.to]?.birthday), img = potPhoto(p.spot);
  const left = !b || b.days > 31 ? '' : b.days === 0 ? 'Birthday is today' : b.days === 1 ? 'Birthday is tomorrow' : `Birthday in ${b.days} days`;
  const sorted = [...cs].sort((x, y) => y.amount - x.amount), top = sorted.length > 4 ? sorted.slice(0, 3) : sorted, rest = sorted.slice(top.length);
  const line = (who, amt, at) => `<div class="row" style="gap:10px;font-size:15px">${personIcon}<span style="flex:1">${who}${at ? ` <span class="mute" style="font-size:12px">· ${esc(ago(new Date(at).toISOString()))}</span>` : ''}</span><b style="font-weight:600">$${amt}</b></div>`;
  return `<div class="card" style="background:#fff;border-radius:22px;display:flex;flex-direction:column;gap:14px">
    <div class="row" style="gap:14px;align-items:flex-start">
      <div style="position:relative;width:84px;height:84px;flex:none;border-radius:16px;overflow:hidden;background:linear-gradient(135deg,#e8f0fe,#e8f0fe);display:grid;place-items:center">${img ? `<img src="${esc(img)}" alt="" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover" onerror="this.remove()">` : ''}${giftIcon(34, '#2563eb')}</div>
      <div style="flex:1;min-width:0"><b style="display:block;font:700 18px/1.25 'Bricolage Grotesque',sans-serif;color:var(--ink)">Gift for ${esc(first(p.to))}</b>
        <span style="display:block;font-size:15px;margin-top:4px">${esc(p.spot?.name || 'A local spot')}${p.spot?.type ? ` · <span class="mute">${esc(p.spot.type)}</span>` : ''}</span>
        <span class="mute" style="display:block;font-size:13px;margin-top:2px">${n} ${n === 1 ? 'friend' : 'friends'} added money${left ? ' · ' + left : ''}</span>
        ${S.potOpenOn && !p.gift ? `<span style="display:flex;align-items:center;gap:6px;font-size:12px;margin-top:6px;flex-wrap:wrap"><span class="chip" style="font-size:12px;padding:2px 9px;${p.open === 'invited' ? 'background:#fff7e6;color:#92400e' : 'background:#e8f0fe;color:#1d4ed8'}">${p.open === 'invited' ? '🔒 Invite only' : 'Open to everyone'}</span>${p.by === S.uid ? `<button type="button" data-act="potopen" data-id="${esc(p.id)}" style="all:unset;cursor:pointer;color:var(--vio);font-weight:600">Change</button>` : ''}</span>` : ''}</div></div>
    <div class="row" style="align-items:baseline;gap:8px"><b style="font:700 30px/1 'Bricolage Grotesque',sans-serif;color:#15803d">$${total}</b><span class="mute" style="font-size:14px">added so far</span></div>
    ${n ? `<div class="stack" style="gap:10px">${top.map(c => line(c.uid === S.uid ? 'You added' : `${esc(first(c.uid))} added`, c.amount, c.at)).join('')}${rest.length ? line(`${rest.length} others added`, rest.reduce((a, c) => a + c.amount, 0)) : ''}</div>` : ''}
    ${S.payOn && cs.some(c => c.paid) ? `<p class="mute" style="margin:-4px 0 0;font-size:13px">$${cs.filter(c => c.paid).reduce((a, c) => a + c.amount, 0)} paid so far</p>` : ''}
    <div class="row" style="gap:8px;flex-wrap:wrap">
      ${me?.paid ? `<span class="chip" style="background:#e8f5ec;color:#166534">You added $${me.amount} · Paid ✓</span>` : `<button class="btn s${me ? ' line' : ''}" style="${me ? 'border-color:#15803d;color:#166534' : ''}" data-act="chip" data-id="${esc(p.id)}">${me ? `You added $${me.amount} · Change` : 'Add money'}</button>${me && S.payOn ? `<button class="btn s" data-act="pay" data-kind="chip" data-id="${esc(p.id)}">Pay ${totalOf(me.amount)}</button>` : ''}`}
      ${S.invitesOn && !p.gift ? `<button class="btn line s" data-act="potinvite" data-id="${esc(p.id)}" style="display:inline-flex;align-items:center;gap:6px"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg>Invite friends</button>` : ''}
      ${p.by === S.uid ? `<button class="btn dark s" data-act="sendpot" data-id="${esc(p.id)}"${total ? '' : ' disabled'}>Send to ${esc(first(p.to))} now</button>${cs.some(c => c.paid) ? '' : `<button class="btn ghost s" data-act="cancelpot" data-id="${esc(p.id)}">Cancel</button>`}` : `<span class="mute" style="font-size:12px">Started by ${esc(first(p.by))}</span>`}
    </div>
  </div>`;
}
function giftCard(g) {
  const from = givers(g), money = g.amount > 0, bday = nearBday(g.to, g.due || g.at);
  return `<button data-act="open" data-id="${esc(g.id)}" style="all:unset;cursor:pointer;display:flex;flex-direction:column;gap:14px;border-radius:22px;padding:20px;color:#fff;background:linear-gradient(135deg,#2563eb,#1d4ed8);box-shadow:0 8px 24px rgba(37,99,235,.25)">
    <div class="row" style="justify-content:space-between;gap:8px"><b style="font:700 14px/1 'Bricolage Grotesque',sans-serif">${bday ? 'Happy Birthday' : 'A gift for you'}</b><span style="font-size:11px;font-weight:600;background:rgba(255,255,255,.2);border-radius:999px;padding:4px 10px">${isCard(g) && S.cards[g.id]?.status === 'ready' ? 'Gift card ✓' : giftPaid(g) ? 'Paid ✓' : from.length > 1 ? 'Group gift' : g.thanked ? 'Thanked' : 'New'}</span></div>
    <div><p style="margin:0;font:800 ${money ? '40px' : '26px'}/1.05 'Bricolage Grotesque',sans-serif">${money ? '$' + g.amount : esc(giftLabel(g))}</p>${money && g.spot?.name ? `<p style="margin:6px 0 0;font-size:15px">${isCard(g) ? `<b>${esc(g.spot.name)}</b> gift card` : `to spend at <b>${esc(g.spot.name)}</b>`}</p>` : ''}</div>
    <div class="row" style="justify-content:space-between;gap:8px;align-items:flex-end"><span style="font-size:13px">From ${esc(names(from))}</span>${isCard(g) ? `<span style="font-size:12px;font-weight:600;opacity:.9">${S.cards[g.id]?.status === 'ready' ? 'Tap to use' : ''}</span>` : g.code ? `<span style="font:600 13px/1 ui-monospace,Menlo,monospace;letter-spacing:.08em;opacity:.9">${esc(fmtCode(g.code))}</span>` : ''}</div>
  </button>`;
}
// My gifts: one total, and a balance for each local shop people sent money for.
// For now a balance is everything received; spending at the shop with one card comes later.
function walletShops() {
  const shops = new Map();
  for (const g of Object.values(S.gifts)) {
    if (g.to !== S.uid || !(g.amount > 0) || !g.spot?.name || isCard(g)) continue;
    const key = g.spot.place_id || g.spot.name.toLowerCase(), paid = !S.payOn || giftPaid(g);
    const s = shops.get(key) || {name: g.spot.name, spot: g.spot, total: 0, waiting: 0, from: new Set(), last: g};
    if (paid) s.total += g.amount; else s.waiting += g.amount;
    givers(g).forEach(u => s.from.add(u));
    if (g.at > s.last.at) { s.last = g; if (potPhoto(g.spot)) s.spot = g.spot; }
    shops.set(key, s);
  }
  return [...shops.values()].sort((x, y) => y.total - x.total || y.waiting - x.waiting);
}
const money2 = n => '$' + n.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
/* ---------- the Wevalla card: a gift balance for each local shop ---------- */
const WHY = {cash: 'Gift money can’t be taken out as cash.', online: 'Gift money is for paying in person at the shop.', chain: 'Gift money only works at local businesses.', no_gift_here: 'You don’t have a gift for this shop.', not_open: 'This gift opens on your birthday.', not_enough: 'Not enough gift money left here. Pay the rest another way.', card_off: 'This card is turned off.', wrong_shop: 'This gift is for a different shop.', used_up: 'This gift is all spent.'};
const zipIn = s => (String(s || '').match(/\b(\d{5})(?:-\d{4})?\b(?!.*\b\d{5}\b)/) || [])[1] || '';
const cityIn = s => { const p = String(s || '').split(',').map(x => x.trim()); return p.length >= 3 ? p[p.length - 3] : ''; };
// Every gift is its own tile and its own card.
function balShops() {
  const now = Date.now();
  return S.balances.map(b => {
    const sp = b.shop || {}, open = !b.available_at || Date.parse(b.available_at) <= now;
    return {key: b.id, bal: b, name: sp.name || 'A local shop', spot: sp, left: open ? b.remaining_cents : 0, given: open ? b.amount_cents : 0, soon: open ? 0 : b.remaining_cents, opens: open ? 0 : Date.parse(b.available_at), gifts: [b.gift]};
  }).sort((x, y) => (y.left > 0) - (x.left > 0) || (y.soon > 0) - (x.soon > 0) || Date.parse(y.bal.created_at || 0) - Date.parse(x.bal.created_at || 0));
}
async function walletApi(body) {
  const {data: {session}} = await sb.auth.getSession();
  const r = await fetch('/api/wallet', {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token || '')}, body: JSON.stringify(body)});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'That did not work. Try again.');
  return j;
}
// Show a gift card's number, expiry and CVC. Stripe draws them in secure frames: the app never sees them.
async function showNumber(id) {
  const b = S.balances.find(x => x.id === id);
  if (!b?.card || !S.sp?.key) throw new Error('The card number can’t be shown yet.');
  await loadStripe();
  const stripe = window.Stripe(S.sp.key);
  const n = await stripe.createEphemeralKeyNonce({issuingCard: b.card});
  if (n.error || !n.nonce) throw new Error(n.error?.message || 'Could not show the card number.');
  const k = await walletApi({action: 'reveal', balance: id, nonce: n.nonce});
  const els = stripe.elements(), style = {base: {color: '#111827', fontSize: '17px', fontFamily: 'ui-monospace, Menlo, monospace', lineHeight: '26px'}};
  const box = $('#rv-box'); if (!box) return;
  box.style.display = 'flex';
  for (const [type, sel] of [['issuingCardNumberDisplay', '#rv-num'], ['issuingCardExpiryDisplay', '#rv-exp'], ['issuingCardCvcDisplay', '#rv-cvc']]) els.create(type, {issuingCard: b.card, nonce: n.nonce, ephemeralKeySecret: k.secret, style}).mount(sel);
  els.create('issuingCardCopyButton', {toCopy: 'number', style: {base: {fontSize: '13px', lineHeight: '26px'}}}).mount('#rv-copy');
}
// Before wallet.sql: one summary card of all gift money (not spendable yet).
function cardFace(left, soon) {
  return `<div style="border-radius:22px;padding:20px;color:#fff;background:linear-gradient(135deg,#111827,#1e3a8a);box-shadow:0 10px 28px rgba(37,99,235,.3);display:flex;flex-direction:column;gap:18px;aspect-ratio:1.586;justify-content:space-between;box-sizing:border-box">
    <div class="row" style="justify-content:space-between;align-items:flex-start"><img src="wordmark.png" alt="wevalla" width="76" height="21" style="display:block;height:21px;width:auto;filter:brightness(0) invert(1)"><span style="font-size:11px;font-weight:700;letter-spacing:.12em;opacity:.85">LOCAL GIFTS</span></div>
    <div><p style="margin:0;font:800 38px/1 'Bricolage Grotesque',sans-serif">${money2(left / 100)}</p><p style="margin:6px 0 0;font-size:13px;opacity:.85">Gift money${soon ? ` · ${money2(soon / 100)} opens later` : ''}</p></div><span></span>
  </div>`;
}
const giftLive = b => !!b.card && b.card_status === 'active';
// One-time setup with the card company, shown inside a gift's screen.
function signupForm(balance) {
  const inp = (n, label, extra = '') => `<label style="display:block;font-size:13px;font-weight:600">${label}<input name="${n}" required ${extra} style="display:block;width:100%;box-sizing:border-box;margin-top:4px"></label>`;
  return `<form class="card stack" data-form="getcard" style="gap:10px;background:#f9fafb"><input type="hidden" name="balance" value="${esc(balance)}"><b style="font-weight:700;font-size:16px">One-time setup</b><p class="mute" style="margin:-4px 0 0;font-size:13px">Card companies need your legal name, home address and mobile number (for security codes). You only do this once; every gift after this turns on with one tap.</p>
    <div class="row" style="gap:8px"><div style="flex:1">${inp('first', 'First name', 'autocomplete="given-name"')}</div><div style="flex:1">${inp('last', 'Last name', 'autocomplete="family-name"')}</div></div>
    ${inp('phone', 'Mobile number', 'type="tel" inputmode="tel" maxlength="20" placeholder="(555) 123-4567" autocomplete="tel"')}
    ${inp('line1', 'Street address', 'autocomplete="address-line1"')}
    <div class="row" style="gap:8px"><div style="flex:2">${inp('city', 'City', 'autocomplete="address-level2"')}</div><div style="flex:1">${inp('state', 'State', 'maxlength="2" placeholder="NJ" autocomplete="address-level1"')}</div><div style="flex:1.4">${inp('zip', 'ZIP', 'inputmode="numeric" maxlength="10" autocomplete="postal-code"')}</div></div>
    <label class="row" style="gap:8px;font-size:13px;align-items:flex-start"><input type="checkbox" name="agree" required style="margin-top:2px"> <span>I agree to the card terms. Each gift's card only works at the shop that gift is for.</span></label>
    <div class="row" style="gap:8px"><button class="btn">Turn on this gift's card</button><button type="button" class="btn ghost" data-act="giftsetup">Cancel</button></div></form>`;
}
const useRow = u => `<div class="row" style="gap:10px;padding:10px 0;border-bottom:1px solid #e5e7eb"><span style="flex:1;min-width:0"><b style="display:block;font-weight:600;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(u.merchant?.name || 'A shop')}</b><span class="mute" style="display:block;font-size:12px">${esc(dayLabel(Date.parse(u.created_at)))}${u.test ? ' · Test' : ''}${u.approved ? '' : ' · ' + esc(WHY[u.reason] || 'Declined.')}</span></span><b style="font-size:15px;${u.approved ? '' : 'color:#991b1b;text-decoration:line-through'}">${money2(u.amount_cents / 100)}</b></div>`;
const thumb = (s, n = 48) => { const img = potPhoto(s.spot); return `<div style="position:relative;width:${n}px;height:${n}px;flex:none;border-radius:${n / 4}px;overflow:hidden;background:#e8f0fe;display:grid;place-items:center;font:700 ${n * .42}px/1 'Bricolage Grotesque',sans-serif;color:#2563eb">${esc((s.name.match(/[A-Za-z0-9]/) || ['?'])[0].toUpperCase())}${img ? `<img src="${esc(img)}" alt="" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover" onerror="this.remove()">` : ''}</div>`; };
const tapIcon = (n = 18, c = 'currentColor') => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8.5 8.5a5 5 0 0 1 0 7M12 6a8.5 8.5 0 0 1 0 12M15.5 3.5a12 12 0 0 1 0 17"/></svg>`;
const stepN = (n, t) => `<div style="display:flex;gap:10px;align-items:flex-start"><span style="flex:none;width:24px;height:24px;border-radius:50%;background:var(--vio);color:#fff;display:grid;place-items:center;font-size:13px;font-weight:700">${n}</span><span style="font-size:15px">${t}</span></div>`;
// One gift's own screen: its card, how to pay with it, a test tap, and its activity.
function vPayAt(c) {
  const s = balShops().find(x => x.key === c.key); if (!s) return '';
  const b = s.bal, live = giftLive(b), g = S.gifts[b.gift], from = g ? names(givers(g)) : 'Someone';
  const test = S.wallet && !S.wallet.live, r = c.result, open = s.left > 0, map = s.spot.address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.name + ' ' + s.spot.address) : '';
  const how = !open ? `<p class="mute" style="margin:0;text-align:center">${s.given ? 'This gift is all spent.' : `This gift opens on ${esc(dayLabel(s.opens))}.`}</p>`
    : live ? `<div class="stack" style="gap:8px">${stepN(1, `Add this gift's card to your phone's wallet (once). Tap <b>Show card number</b> below.`)}${stepN(2, `At ${esc(s.name)}, tell them you're paying by phone.`)}${stepN(3, `Choose the card ending <b>${esc(b.card_last4 || '····')}</b> in your wallet and hold your phone near the reader. Up to ${money2(s.left / 100)} comes out of this gift.`)}</div>
      <div class="card stack" style="gap:10px;background:#f9fafb"><button type="button" class="btn line" data-act="reveal" data-id="${esc(b.id)}">Show card number</button>
        <div id="rv-box" style="display:none;flex-direction:column;gap:8px"><span class="mute" style="font-size:12px">Card number</span><div class="row" style="gap:8px;align-items:center"><div id="rv-num" style="flex:1;min-height:26px"></div><div id="rv-copy" style="width:60px;height:26px"></div></div><div class="row" style="gap:16px"><span style="flex:1"><span class="mute" style="font-size:12px">Expires</span><div id="rv-exp" style="min-height:26px"></div></span><span style="flex:1"><span class="mute" style="font-size:12px">CVC</span><div id="rv-cvc" style="min-height:26px"></div></span></div></div>
        <p class="mute" style="margin:0;font-size:12px">To add it to Apple Wallet: open <b>Wallet</b>, tap <b>+</b>, choose <b>Debit or Credit Card</b>, then <b>Enter Card Details Manually</b>. Only you can see this number.</p></div>`
    : !S.wallet?.card ? `<p class="mute" style="margin:0;text-align:center">Paying by phone is coming soon. Your gift is saved for you here.</p>`
    : c.form && !S.holder ? signupForm(b.id)
    : `<p style="margin:0;font-size:15px;text-align:center">Turn on this gift's own card. It only works at ${esc(s.name)}, up to what's left.</p><button class="btn" type="button" data-act="${S.holder ? 'giftcard' : 'giftsetup'}" data-id="${esc(b.id)}">Turn on this gift's card</button>`;
  const uses = (S.cardUse || []).filter(u => u.balance === b.id);
  return `<div class="sheet" data-act="sheetbg"><div class="pay stack" role="dialog" aria-modal="true" aria-label="Pay at ${esc(s.name)}" style="gap:14px">
    <div class="row" style="justify-content:space-between"><span class="tag" style="font-size:11px">Pay with this gift</span><button type="button" class="btn ghost s" data-act="cancel">Close</button></div>
    <div style="border-radius:22px;padding:20px;color:#fff;background:linear-gradient(135deg,#111827,#1e3a8a);display:flex;flex-direction:column;gap:14px;box-shadow:0 10px 28px rgba(37,99,235,.3)">
      <div class="row" style="justify-content:space-between;align-items:center"><img src="wordmark.png" alt="wevalla" width="68" height="19" style="display:block;height:19px;width:auto;filter:brightness(0) invert(1)"><span style="font-size:11px;font-weight:700;letter-spacing:.12em;opacity:.85">ONLY AT THIS SHOP</span></div>
      <div class="row" style="gap:12px;align-items:center">${thumb(s, 52)}<div style="min-width:0"><b style="display:block;font:700 20px/1.2 'Bricolage Grotesque',sans-serif">${esc(s.name)}</b><span style="font-size:12px;opacity:.85">${esc(s.spot.address || '')}</span></div></div>
      <div><p style="margin:0;font:800 40px/1 'Bricolage Grotesque',sans-serif">${money2((s.given ? s.left : s.soon) / 100)}</p><p style="margin:6px 0 0;font-size:13px;opacity:.85">${s.given ? `left of ${money2(s.given / 100)}` : `Opens ${esc(dayLabel(s.opens))}`}${from !== 'Someone' ? ` · from ${esc(from)}` : ''}</p></div>
      <div class="row" style="justify-content:space-between;align-items:center;gap:8px"><span style="font:600 14px/1 ui-monospace,Menlo,monospace;letter-spacing:.08em">•••• ${live ? esc(b.card_last4 || '····') : '····'}</span><span style="font-size:11px;font-weight:600;background:rgba(255,255,255,.2);border-radius:999px;padding:4px 10px">${s.given && !open ? 'All spent' : live ? (open ? (test ? 'Test card · ready' : 'Ready to tap') : 'Card on') : 'Card not on yet'}</span></div>
    </div>
    ${how}
    ${open && test ? `<form class="card stack" data-form="testtap" style="gap:8px;background:#f9fafb"><b style="font-weight:600">Try a test tap</b><div class="row" style="gap:8px"><select name="where" aria-label="Where" style="flex:1.4"><option value="">At ${esc(s.name)}</option><option value="other">At a different shop</option><option value="chain">At Walmart</option></select><input name="amount" type="number" min="1" max="1000" step="0.01" value="${esc(c.amt || Math.min(10, s.left / 100))}" aria-label="Amount in dollars" style="flex:1;min-width:0"></div><button class="btn s">Test tap</button>${r ? `<p role="status" style="margin:0;padding:8px 10px;border-radius:10px;font-size:14px;font-weight:600;background:${r.approved ? '#e8f5ec;color:#166534' : '#fdecec;color:#991b1b'}">${r.approved ? `✓ Approved: ${esc(r.amount)} at ${esc(r.where)}` : `✕ Declined at ${esc(r.where)}. ${esc(r.text)}`}</p>` : ''}<span class="mute" style="font-size:12px">Pretend purchase. No real money moves.</span></form>` : ''}
    ${uses.length ? `<div class="stack" style="gap:2px"><b style="font-weight:600">This gift's activity</b>${uses.map(useRow).join('')}</div>` : ''}
    <div class="row" style="gap:8px">${map ? `<a class="btn line s" href="${esc(map)}" target="_blank" rel="noopener" style="flex:1;display:grid;place-items:center;text-decoration:none">Directions</a>` : ''}${g ? `<button type="button" class="btn line s" data-act="opennote" data-id="${esc(g.id)}" style="flex:1">Read the note</button>` : ''}</div>
    <p class="mute" style="margin:0;font-size:12px;text-align:center">This gift's card is declined everywhere except ${esc(s.name)}.</p>
  </div></div>`;
}
// A received gift is done once its money is all spent (or it never had money and you said thanks).
function giftDone(g) {
  if (S.balOn) { const b = S.balances.find(x => x.gift === g.id); if (b) return b.remaining_cents <= 0; }
  return !(g.amount > 0) && g.thanked;
}
// Transactions: used gifts, every card tap, and every gift you've received or sent.
function vHistory() {
  const head = `${header()}<a href="#me" class="btn line s" style="align-self:flex-start;border-color:#d1d5db;color:var(--ink);display:inline-grid;place-items:center;text-decoration:none">‹ Menu</a><h1>Transactions</h1>`;
  const row = (g, who, right) => `<button data-act="open" data-id="${esc(g.id)}" style="all:unset;cursor:pointer;display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #e5e7eb">${av(who, 40)}<span style="flex:1;min-width:0"><b style="display:block;font-weight:600;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(giftLabel(g))}</b><span class="mute" style="display:block;font-size:12px">${esc(dayLabel(g.at))}</span></span>${right}</button>`;
  const pill = (t, c) => `<span style="flex:none;font-size:11px;font-weight:600;border-radius:999px;padding:3px 9px;${c}">${t}</span>`;
  const balOf = g => S.balOn ? S.balances.find(x => x.gift === g.id) : null;
  const status = g => { const b = balOf(g); return b ? (b.remaining_cents <= 0 ? pill('Spent', 'background:#f3f4f6;color:#374151') : pill(`${money2(b.remaining_cents / 100)} left`, 'background:#e8f5ec;color:#166534')) : giftPaid(g) ? pill('Paid ✓', 'background:#e8f5ec;color:#166534') : g.amount > 0 && S.payOn ? pill('Not paid', 'background:#fff7e6;color:#92400e') : ''; };
  const got = Object.values(S.gifts).filter(g => g.to === S.uid).sort((a, b) => b.at - a.at);
  const sent = Object.values(S.gifts).filter(g => g.from === S.uid || (g.pot && S.chips[g.pot + '_' + S.uid])).filter(g => g.to !== S.uid).sort((a, b) => b.at - a.at);
  const used = S.balOn ? balShops().filter(s => s.left <= 0 && s.soon <= 0) : [];
  const box = (title, sub, inner) => `<h2 style="margin-top:8px">${title}</h2>${sub ? `<p class="mute" style="margin:-8px 0 0;font-size:14px">${sub}</p>` : ''}<div class="card stack" style="gap:0;padding:4px 16px">${inner}</div>`;
  let h = `<div class="stack">${head}`;
  if (used.length) h += box('Used gifts', 'All spent. Tap one to see where it went.', used.map(s => `<button data-act="payat" data-id="${esc(s.key)}" style="all:unset;cursor:pointer;display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #e5e7eb">${thumb(s, 40)}<span style="flex:1;min-width:0"><b style="display:block;font-weight:600;font-size:15px">${esc(s.name)}</b><span class="mute" style="font-size:12px">${money2(s.bal.amount_cents / 100)} gift${S.gifts[s.bal.gift] ? ' · from ' + esc(names(givers(S.gifts[s.bal.gift]))) : ''}</span></span>${pill('Spent', 'background:#f3f4f6;color:#374151')}</button>`).join(''));
  const taps = S.cardUse || [];
  if (taps.length) h += box('Card activity', 'Every tap of your gift cards.', taps.map(u => { const b = S.balances.find(x => x.id === u.balance); return useRow({...u, merchant: {...u.merchant, name: (u.merchant?.name || 'A shop') + (b && b.shop?.name && !sameShopName(b.shop.name, u.merchant?.name) ? ` (gift for ${b.shop.name})` : '')}}); }).join('')) + (taps.some(u => u.test) && S.wallet && !S.wallet.live ? `<button class="btn ghost s" data-act="undotests" style="align-self:center">Undo test purchases</button>` : '');
  h += box('Gifts you received', '', got.length ? got.map(g => row(g, givers(g)[0], status(g))).join('') : '<p class="mute" style="margin:10px 0">Nothing yet.</p>');
  h += box('Gifts you sent', '', sent.length ? sent.map(g => row(g, g.to, status(g))).join('') : '<p class="mute" style="margin:10px 0">Nothing yet.</p>');
  return h + `</div>`;
}
const sameShopName = (a, b) => String(a || '').toLowerCase().replace(/[^a-z0-9]/g, '') === String(b || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function vWallet() {
  const gs = Object.values(S.gifts).filter(g => g.to === S.uid && !giftDone(g)).sort((a, b) => b.at - a.at);
  const head = `${header()}<a href="#me" class="btn line s" style="align-self:flex-start;border-color:#d1d5db;color:var(--ink);display:inline-grid;place-items:center;text-decoration:none">‹ Menu</a><h1>My gifts</h1>`;
  const notes = gs.length ? `<h2 style="margin-top:8px">Notes from your people</h2><p class="mute" style="margin:-8px 0 0;font-size:14px">Tap one to read the note and say thanks.</p>${gs.map(giftCard).join('')}` : '';
  const empty = `<div class="card" style="background:#e8f0fe"><h2>Nothing here yet</h2><p style="margin:6px 0 0;font-size:14px">When someone sends you money for a local shop, it shows up here as its own gift card.</p></div>`;
  if (!S.balOn) {
    // Before supabase/wallet.sql is run: show gifts by shop, not spendable yet.
    const shops = walletShops(), total = shops.reduce((a, s) => a + s.total, 0), waiting = shops.reduce((a, s) => a + s.waiting, 0);
    return `<div class="stack">${head}${cardFace(total * 100, 0)}
    ${shops.length ? `<div class="card stack" style="gap:2px;padding:6px 16px">${shops.map(s => `<button data-act="open" data-id="${esc(s.last.id)}" class="row" style="all:unset;cursor:pointer;display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #e5e7eb">${thumb(s)}<span style="flex:1;min-width:0"><b style="display:block;font-weight:600;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.name)}</b><span class="mute" style="display:block;font-size:12px;line-height:1.35;margin-top:2px">Only at this shop · from ${esc(names([...s.from]))}</span></span><span style="text-align:right"><b style="display:block;font-weight:700;font-size:16px">${money2(s.total)}</b>${s.waiting ? `<span class="mute" style="font-size:11px">+${money2(s.waiting)} on its way</span>` : ''}</span></button>`).join('')}</div>` : empty}
    ${notes}<p class="mute">Early version: balances are not spendable yet.</p></div>`;
  }
  const shops = balShops().filter(s => s.left > 0 || s.soon > 0), used = S.balances.length - shops.length, left = shops.reduce((a, s) => a + s.left, 0), soon = shops.reduce((a, s) => a + s.soon, 0);
  const from = s => { const g = S.gifts[s.bal.gift]; return g ? names(givers(g)) : 'Someone'; };
  const row = s => { const pct = s.given ? Math.round(100 * s.left / s.given) : 0, open = s.left > 0, live = giftLive(s.bal);
    return `<button data-act="payat" data-id="${esc(s.key)}" aria-label="${esc(s.name)}: ${money2(s.left / 100)} left. Tap to use this gift." style="all:unset;cursor:pointer;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;padding:14px 16px;border-radius:18px;border:1px solid var(--line);background:#fff">
      <span style="display:flex;align-items:center;gap:12px">${thumb(s)}<span style="flex:1;min-width:0"><b style="display:block;font-weight:600;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.name)}</b><span class="mute" style="display:block;font-size:12px;line-height:1.35;margin-top:2px">${esc([cityIn(s.spot.address), from(s) !== 'Someone' ? 'from ' + from(s) : ''].filter(Boolean).join(' · '))}</span></span>
      <span style="text-align:right;flex:none"><b style="display:block;font:700 20px/1.1 'Bricolage Grotesque',sans-serif;color:${open ? '#15803d' : s.given ? 'var(--ink)' : 'var(--mute)'}">${money2((s.given ? s.left : s.soon) / 100)}</b><span class="mute" style="font-size:11px">${s.given ? `left of ${money2(s.given / 100)}` : `opens ${esc(dayLabel(s.opens))}`}</span></span></span>
      ${s.given ? `<span aria-hidden="true" style="display:block;height:5px;border-radius:5px;background:#e5e7eb;overflow:hidden"><span style="display:block;height:100%;width:${pct}%;background:#15803d"></span></span>` : ''}
      <span style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px"><span class="mute">${live ? `Card •••• ${esc(s.bal.card_last4 || '····')}` : open ? 'Only works at this shop' : s.given ? 'All spent' : 'Opens on your birthday'}</span>${open ? `<span style="display:inline-flex;align-items:center;gap:6px;background:var(--vio);color:#fff;font-weight:600;border-radius:999px;padding:7px 14px">${tapIcon(16)}${live ? 'Pay here' : 'Use this gift'}</span>` : ''}</span></button>`; };
  const n = shops.length;
  const sum = n ? `<div class="card" style="display:flex;align-items:center;gap:14px;background:#e8f0fe;border:0"><span style="flex:1"><b style="display:block;font:800 28px/1 'Bricolage Grotesque',sans-serif">${money2(left / 100)}</b><span style="font-size:13px">ready to spend across ${n} ${n === 1 ? 'gift' : 'gifts'}${soon ? ` · ${money2(soon / 100)} opens later` : ''}</span></span></div>` : '';
  return `<div class="stack">${head}${sum}
  ${n ? `<h2 style="margin-top:4px">Your gifts</h2><p class="mute" style="margin:-8px 0 0;font-size:14px">Every gift is its own card for one shop. Tap a gift to use it.</p><div class="stack" style="gap:10px">${shops.map(row).join('')}</div>` : empty}
  ${notes}
  <a href="#history" class="btn line s" style="align-self:center;display:inline-grid;place-items:center;text-decoration:none;border-color:#d1d5db;color:var(--ink)">${used ? `${used} used ${used === 1 ? 'gift' : 'gifts'} and card activity in Transactions` : 'See Transactions'}</a>
  ${S.wallet?.live ? '' : `<p class="mute" style="font-size:13px">Test mode: cards and taps here are pretend and no real money moves.</p>`}</div>`;
}
/* ---------- paying with Venmo or PayPal ---------- */
function giftPaid(g) { if (!S.payOn) return false; if (g.pot) { const cs = chipsOf(g.pot); return cs.length > 0 && cs.every(c => c.paid); } return g.paid && g.amount > 0; }
// The To pay list. On Home it has an ✕ that moves it to your profile until something new needs paying.
/* ---------- Home cards with an ✕: hiding one moves it to your profile until something new shows up ---------- */
const HIDE_KEY = k => k === 'topay' ? 'hb-topay-hidden' : 'hb-hide-' + k;
function homeIds(k) {
  if (k === 'topay') return S.payOn ? toPay().map(o => o.kind + ':' + o.id) : [];
  if (k === 'sched') return scheduled().map(g => g.id);
  if (k === 'pots') return S.potsOff ? [] : openPots().map(p => p.id);
  if (k === 'asks') return Object.values(S.friends).filter(f => f.status === 'pending' && f.incoming).map(f => f.uid);
  if (k === 'turn') { const t = waitingChain(); return t ? [t.at(-1).id] : []; }
  return [];
}
const onHome = k => { const hid = (store(HIDE_KEY(k)) || '').split(','); return homeIds(k).some(id => !hid.includes(id)); };
const xBtn = (k, color) => `<button data-act="hidecard" data-id="${k}" aria-label="Hide from Home. It stays in your profile." title="Hide (it stays in your profile)" style="all:unset;cursor:pointer;position:absolute;top:10px;right:10px;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;color:${color || 'var(--ink)'};font-size:18px">✕</button>`;
function turnCard(turn, closable) {
  return `<div class="card stack" style="gap:12px;background:#e8f0fe;border:2px solid var(--vio);position:relative">${closable ? xBtn('turn') : ''}<div><h2 style="padding-right:30px">Your turn to pass it on</h2><p style="margin:4px 0 0;font-size:14px">${esc(first(turn.at(-1).from))} sent you a gift. Send one to someone else.</p></div>${chainLine(turn, true)}<button class="btn" data-act="send" data-chain="${esc(turn[0].chain)}">Pass it on</button></div>`;
}
// Invites to join a circle, from friends. Join shares your birthday with everyone in it.
function circleInvCard() {
  const mine = (S.circleInvites || []).filter(i => i.user_id === S.uid);
  if (!mine.length) return '';
  return `<div class="card stack" id="circleinv" style="gap:10px;background:#e8f0fe"><h2>Circle ${mine.length === 1 ? 'invite' : 'invites'}</h2>${mine.map(i => `<div class="stack" style="gap:8px;padding:4px 0"><p style="margin:0;font-size:15px"><b style="font-weight:600">${esc(fn(i.inviter_name) || 'A friend')}</b> invited you to join <b style="font-weight:600">${esc(i.circle_name || 'a circle')}</b>.</p><p class="mute" style="margin:-4px 0 0;font-size:13px">Everyone in the circle sees each other's birthdays.</p><div class="row" style="gap:8px"><button class="btn s" data-act="cjoin" data-id="${esc(i.circle)}">Join</button><button class="btn ghost s" data-act="cno" data-id="${esc(i.circle)}">No thanks</button></div></div>`).join('')}</div>`;
}
function asksCard(asks, closable) {
  return `<div class="card stack" style="gap:10px;background:#e8f0fe;position:relative">${closable ? xBtn('asks') : ''}<h2 style="padding-right:30px">Friend ${asks.length === 1 ? 'request' : 'requests'}</h2>${asks.map(f => `<div class="row" style="gap:8px"><div style="flex:1"><b style="display:block;font-weight:600">${esc(f.name)}</b><span class="mute" style="font-size:12px">${f.username ? '@' + esc(f.username) + ' · ' : ''}wants to be friends</span></div><button class="btn s" data-act="befriend" data-id="${esc(f.uid)}">Accept</button><button class="btn ghost s" data-act="unfriend" data-id="${esc(f.uid)}">Decline</button></div>`).join('')}</div>`;
}
function potsCard(pots, closable) {
  return `<div class="stack" style="gap:10px;position:relative">${closable ? xBtn('pots').replace('top:10px;right:10px', 'top:-4px;right:4px') : ''}<h2 style="padding-right:30px">Group gifts</h2>${pots.map(vPot).join('')}</div>`;
}
function schedCard(sch, closable) {
  return `<div class="card stack" style="gap:10px;position:relative">${closable ? xBtn('sched') : ''}<h2 style="padding-right:30px">Scheduled</h2>${sch.map(g => `<div class="row" style="gap:8px"><span style="flex:1;font-size:14px">${esc(giftLabel(g))} for <b style="font-weight:600">${esc(first(g.to))}</b><br><span class="mute" style="font-size:12px">Arrives ${esc(dayLabel(g.due))}${g.paid ? ' · Paid ✓' : ''}</span></span>${g.paid ? '' : `<button class="btn ghost s" data-act="unsched" data-id="${esc(g.id)}">Cancel</button>`}</div>`).join('')}</div>`;
}
function toPayCard(owe, closable) {
  return `<div class="card stack" style="gap:10px;background:#e8f5ec;color:#166534;position:relative"><h2 style="color:var(--ink);padding-right:30px">To pay</h2>${closable ? xBtn('topay', '#166534') : ''}${owe.map(o => `<div class="row" style="gap:8px"><span style="flex:1;font-size:14px">${esc(o.label)}</span><button class="btn s" data-act="pay" data-kind="${o.kind}" data-id="${esc(o.id)}">Pay ${totalOf(o.amount)}</button></div>`).join('')}</div>`;
}
// Service fee on top of each payment, set on the server (api/_fee.js). Amounts in cents.
const feeOf = a => (S.fee?.pct > 0 || S.fee?.flat > 0 ? Math.max(Math.round(S.fee.min * 100), Math.round((S.fee.flat || 0) * 100 + a * S.fee.pct)) : 0);
const usd = c => '$' + (c % 100 ? (c / 100).toFixed(2) : c / 100);
const totalOf = a => usd(a * 100 + feeOf(a));
const feeNote = () => !feeOf(1) ? '' : S.fee.flat > 0 ? ` A service fee of ${S.fee.pct ? S.fee.pct + '% + ' : ''}${usd(Math.round(S.fee.flat * 100))} is added.` : ` A ${S.fee.pct}% service fee (at least ${usd(Math.round(S.fee.min * 100))}) is added.`;
function toPay() {
  const out = [];
  for (const g of Object.values(S.gifts)) if (g.from === S.uid && !g.pot && g.amount > 0 && !g.paid) out.push({kind: 'gift', id: g.id, amount: g.amount, label: `${g.label} for ${first(g.to)}`});
  for (const c of Object.values(S.chips)) { const p = S.pots[c.pot]; if (c.uid === S.uid && !c.paid && p) out.push({kind: 'chip', id: p.id, amount: c.amount, label: `Money you added for ${first(p.to)} at ${p.spot?.name || 'a local spot'}`}); }
  return out;
}
let ppLoad = null;
function loadPayPal() {
  if (window.paypal?.Buttons) return Promise.resolve();
  if (!ppLoad) ppLoad = new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(S.pp.clientId)}&currency=USD&intent=capture&components=buttons&enable-funding=venmo${S.pp.live ? '' : '&buyer-country=US'}`;
    s.onload = ok; s.onerror = () => { ppLoad = null; fail(new Error('paypal sdk')); };
    document.head.appendChild(s);
  });
  return ppLoad;
}
async function payApi(body) {
  const {data: {session}} = await sb.auth.getSession();
  const r = await fetch('/api/pay', {method: 'POST', headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token || '')}, body: JSON.stringify(body)});
  const j = await r.json().catch(() => ({}));
  if (!r.ok && !j.retry) throw new Error(j.error || 'The payment did not go through.');
  return j;
}
async function askCard(g) {
  if (S.cardAsked[g.id]) return;
  S.cardAsked[g.id] = true;
  try { const r = await payApi({action: 'card', id: g.id}); if (r.status && r.status !== 'none') S.cards[g.id] = {status: r.status, link: r.link || S.cards[g.id]?.link}; }
  catch (_) {}
  render();
}
function cardBox(g) {
  const c = S.cards[g.id];
  if (c?.status === 'ready' && /^https:\/\//.test(c.link || '')) return `<a class="btn" href="${esc(c.link)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:grid;place-items:center">Open your ${esc(g.spot.name)} gift card</a>
    <p class="mute" style="margin:0;font-size:13px">Shows your card number or code to use at ${esc(g.spot.name)}.${S.tc?.live ? '' : ' Practice mode: this is a test card.'}</p>`;
  if (!g.paid) return `<p class="mute" style="margin:0">Your ${esc(g.spot.name)} gift card arrives as soon as ${esc(first(g.from))} pays for it.</p>`;
  if (S.cardsOn) setTimeout(() => askCard(g));
  return `<p class="mute" style="margin:0">${c?.status === 'failed' ? 'Your gift card hit a snag. We\'re trying again.' : 'Getting your gift card ready…'}</p>`;
}
function closePay() {
  $('#paysheet').innerHTML = '';
  // Just started a group gift: after paying (or "Pay later"), invite friends next.
  const pid = S.inviteNext; S.inviteNext = null;
  if (pid && S.invitesOn && S.pots[pid] && !S.compose) { S.compose = {mode: 'invite', pot: pid}; render(); }
}
/* ---------- Apple Pay, Google Pay and card, through Stripe ---------- */
const payWays = () => [S.sp && 'Apple Pay, Google Pay, card', S.pp && 'Venmo, PayPal'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' or $1');
const payNote = () => {
  const live = S.sp ? S.sp.live : S.pp?.live, ways = [S.sp && 'Apple Pay, Google Pay, card', S.pp && 'Venmo, PayPal'].filter(Boolean).join(', ');
  if (live) return `You pay Wevalla with ${ways}.`;
  return `Practice mode: no real money moves.${S.sp ? ' For a test card use 4242 4242 4242 4242, any future date, any 3 digits.' : ''}${S.pp ? ' For Venmo or PayPal, use a sandbox test account.' : ''}`;
};
let stLoad = null, ST = null;
function loadStripe() {
  if (window.Stripe) return Promise.resolve();
  if (!stLoad) stLoad = new Promise((ok, fail) => { const t = document.createElement('script'); t.src = 'https://js.stripe.com/v3/'; t.onload = ok; t.onerror = () => { stLoad = null; fail(new Error('stripe')); }; document.head.appendChild(t); });
  return stLoad;
}
async function stripeDone(pi, o) {
  const j = await payApi({action: 'stripe-confirm', pi});
  const how = {apple_pay: ' with Apple Pay', google_pay: ' with Google Pay', card: ' by card'}[j.method] || '';
  ST = null; closePay(); flash(`Paid ${totalOf(o.amount)}${how}. Thank you!`); await load();
}
async function startStripe(o) {
  ST = null;
  const note = $('#pp-note');
  try {
    await loadStripe();
    const stripe = ST?.stripe || window.Stripe(S.sp.key);
    if (!$('#st-express')) return; // the sheet was closed meanwhile
    // Stripe's "deferred" setup: the form is shown first; the payment is created only when Pay is tapped.
    const cents = o.amount * 100 + feeOf(o.amount);
    const elements = stripe.elements({mode: 'payment', amount: cents, currency: 'usd', appearance: {theme: 'stripe', variables: {colorPrimary: '#2563eb', borderRadius: '12px', fontFamily: 'Inter, system-ui, sans-serif'}}, fonts: [{cssSrc: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap'}]});
    ST = {stripe, elements, o, card: null};
    const confirm = async () => {
      // 1. Check the form, right when Pay is tapped (Stripe requires this first).
      const sub = await elements.submit();
      if (sub.error) { flash(sub.error.message || 'Check your card details.'); return false; }
      // 2. Make the payment on our server (the amount comes from the database).
      let made;
      try { made = await payApi({action: 'stripe-create', kind: o.kind, id: o.id}); } catch (e) { flash(e.message); return false; }
      // 3. Charge it.
      const {error, paymentIntent} = await stripe.confirmPayment({elements, clientSecret: made.clientSecret, redirect: 'if_required', confirmParams: {return_url: `${location.origin}/#home`}});
      if (error) { flash(error.message || 'The payment did not go through.'); return false; }
      if (paymentIntent?.status === 'succeeded' || paymentIntent?.status === 'processing') await stripeDone(made.id, o);
      return true;
    };
    ST.confirm = confirm;
    const ex = elements.create('expressCheckout', {buttonHeight: 48, buttonType: {applePay: 'plain', googlePay: 'plain'}, buttonTheme: {applePay: 'black', googlePay: 'black'}, paymentMethods: {applePay: 'always', googlePay: 'always', link: 'never', paypal: 'never', amazonPay: 'never'}});
    ex.on('ready', e => { const any = e.availablePaymentMethods && Object.values(e.availablePaymentMethods).some(Boolean); if (!any) { const x = $('#st-express'); if (x) x.style.display = 'none'; } });
    ex.on('confirm', async () => { await confirm(); });
    ex.mount('#st-express');
  } catch (e) {
    console.error(e);
    const x = $('#st-express'); if (x) x.style.display = 'none';
    const b = $('#st-cardbtn'); if (b) b.style.display = 'none';
    if (note) note.textContent = (S.pp ? 'Apple Pay and card are not available right now. Use Venmo or PayPal. ' : 'Payments could not load. Check your connection and try again. ') + (e.message && !/stripe/.test(e.message) ? `(${e.message})` : '');
  }
}
async function openPay(o) {
  $('#paysheet').innerHTML = `<div class="sheet" data-act="paybg"><div class="pay stack" role="dialog" aria-modal="true" aria-label="Pay">
    <div class="row" style="justify-content:space-between"><h2 style="font-size:22px">Pay ${totalOf(o.amount)}</h2><button type="button" class="btn ghost s" data-act="paylater">Pay later</button></div>
    <div class="card" style="background:#e8f5ec;color:#166534"><p style="margin:0;font-size:15px;font-weight:600">${esc(o.label)}</p>${feeOf(o.amount) ? `<div style="margin-top:8px;font-size:14px;display:grid;grid-template-columns:1fr auto;gap:2px 12px"><span>Gift</span><span>${usd(o.amount * 100)}</span><span>Service fee</span><span>${usd(feeOf(o.amount))}</span><b style="font-weight:600">Total</b><b style="font-weight:600">${totalOf(o.amount)}</b></div>` : ''}</div>
    ${S.sp ? `<div id="st-express" style="min-height:48px"></div>` : ''}
    ${S.pp ? `<div id="pp-venmo"></div><div id="pp-paypal"></div>` : ''}
    ${S.sp ? `<button type="button" class="btn line" data-act="stcard" id="st-cardbtn" style="display:flex;align-items:center;justify-content:center;gap:8px"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>Pay with card</button><div id="st-card" class="stack" style="gap:10px;display:none"><div id="st-el"></div><button type="button" class="btn" id="st-pay" data-act="stpay">Pay ${totalOf(o.amount)}</button></div>` : '<div id="pp-card"></div>'}
    <p class="mute" id="pp-note" style="margin:0">${payNote()}</p></div></div>`;
  if (S.sp) startStripe(o);
  if (!S.pp) return;
  let lastErr = '';
  try { await loadPayPal(); } catch (_) { $('#pp-note').textContent = 'Could not load Venmo and PayPal. Check your connection and try again.'; return; }
  const P = window.paypal;
  const make = src => P.Buttons({
    fundingSource: src, style: {shape: 'pill', height: 48},
    createOrder: async () => { lastErr = ''; try { return (await payApi({action: 'create', kind: o.kind, id: o.id, source: src})).orderID; } catch (e) { lastErr = e.message; throw e; } },
    onApprove: async (d, actions) => {
      try {
        const j = await payApi({action: 'capture', orderID: d.orderID});
        if (j.retry) { flash(j.error); return actions.restart(); }
        closePay(); flash(`Paid ${totalOf(o.amount)}${j.method === 'venmo' ? ' with Venmo' : ''}. Thank you!`); await load();
      } catch (e) { flash(e.message); }
    },
    onError: err => { console.error(err); flash(lastErr || 'The payment did not go through. Try again.'); },
  });
  const v = make(P.FUNDING.VENMO);
  if (v.isEligible()) v.render('#pp-venmo'); else $('#pp-venmo').innerHTML = `<p class="mute" style="margin:0;font-size:13px">Venmo appears on phones in the US with the Venmo app. You can use PayPal or a card below.</p>`;
  const pp = make(P.FUNDING.PAYPAL); if (pp.isEligible()) pp.render('#pp-paypal');
  if (!S.sp) { const cd = make(P.FUNDING.CARD); if (cd.isEligible()) cd.render('#pp-card'); }
}
function vShop() {
  const ps = people(), who = S.shopFor && S.profiles[S.shopFor] ? S.shopFor : '';
  let res = '';
  if (S.searching) res = `<p class="mute" style="margin:0">Searching…</p>`;
  else if (S.searchErr) res = `<p class="mute" style="margin:0;color:#b91c1c">${esc(S.searchErr)}</p>`;
  else if (S.places) res = S.places.length ? `<div class="list">${S.places.map((p, i) => `<div class="row"><div style="flex:1"><b style="display:block;font-weight:600;font-size:15px">${esc(p.name)}</b><span class="mute" style="font-size:12px">${p.type ? esc(p.type) + ' · ' : ''}${p.rating ? esc(p.rating.toFixed(1)) + '★ · ' : ''}${esc(p.address)}</span></div>${S.favMode ? (favsOf(S.uid).some(f => sameSpot(f, p)) ? `<button class="chip" style="cursor:pointer;display:flex;gap:4px;align-items:center" data-act="unfavp" data-id="${i}" title="Tap to remove">${heart(12)} Added</button>` : `<button class="btn line s" style="display:flex;gap:6px;align-items:center" data-act="addfav" data-id="${i}">${heart(14, '#2563eb')} Add</button>`) : `<button class="btn s" data-act="local" data-id="${i}">Treat them</button>`}</div>`).join('')}</div>${S.next ? `<button class="btn line" data-act="moreplaces"${S.loadingMore ? ' disabled' : ''}>${S.loadingMore ? 'Loading…' : 'Load more places'}</button>` : S.places.length >= 8 ? `<p class="mute" style="margin:0;font-size:13px;text-align:center">That's every place Google has for this search. Try another kind of place above, or a nearby town.</p>` : ''}<p class="mute" style="margin:0;font-size:12px">Local businesses only${S.hidden ? ` · ${S.hidden} ${S.hidden === 1 ? 'chain' : 'chains'} hidden` : ''} · Results from Google</p>` : `<p class="mute" style="margin:0">${S.hidden ? 'Only chains came up here, and Wevalla shows local businesses only. Try another kind of place, or a nearby town.' : 'No places found. Check the spelling, or change the city.'}</p>`;
  const pin = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5f6672" stroke-width="2" aria-hidden="true" style="position:absolute;left:16px;top:50%;transform:translateY(-50%)"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>`;
  if (S.favMode) return vFavPick(res, pin);
  const wf = who ? favsOf(who) : [];
  const opt = (id, on, title, sub, icon) => `<button data-act="giftmode" data-id="${id}" aria-pressed="${on}" style="all:unset;cursor:pointer;box-sizing:border-box;flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;padding:14px;border-radius:16px;border:${on ? '2px solid var(--vio)' : '1px solid var(--line)'};background:${on ? '#eef4ff' : '#fff'};${on ? '' : 'margin:1px'}"><span style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:15px;color:${on ? 'var(--vio2)' : 'var(--ink)'}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>${title}</span><span class="mute" style="font-size:12px;line-height:1.35">${sub}</span></button>`;
  return `<div class="stack">${header()}<h1>${who ? `Celebrate ${esc(first(who))}` : 'Celebrate someone'}</h1>
  ${S.potsOff ? '' : `<div class="row" role="group" aria-label="Who's giving?" style="gap:10px;align-items:stretch">${opt('solo', !S.wantGroup, 'Personal gift', 'A gift from just you', '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>')}${opt('group', !!S.wantGroup, 'Group gift', 'Invite friends to add money', '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>')}</div>`}
  ${ps.length ? `<div class="stack" style="gap:8px"><label style="margin:0">Who's it for?</label><div class="pills" style="flex-wrap:nowrap;overflow-x:auto;padding-bottom:2px">${ps.map(p => `<button class="pill" style="flex:none" aria-pressed="${p.uid === who}" data-act="for" data-id="${esc(p.uid)}">${esc(first(p.uid))}</button>`).join('')}</div></div>`
    : `<p class="mute" style="margin:0">Add friends first: <a href="#circle" style="color:var(--vio);font-weight:600">find friends</a>.</p>`}
  ${who ? `<p style="margin:-4px 0 0;font-size:13px;${S.profiles[who]?.area ? 'color:var(--vio);font-weight:600' : 'color:#b91c1c'}">${S.profiles[who]?.area ? `📍 ${esc(first(who))}'s city: ${esc(S.profiles[who].area)}` : `${esc(first(who))} hasn't added a city to their profile yet`}${S.profiles[who]?.area && S.zip && S.zip !== S.profiles[who].area ? ' · you changed it below' : ''}</p>` : ''}
  ${wf.length ? `<div class="card stack" style="gap:6px;background:#fff;border:1px solid var(--line)"><h2 style="display:flex;gap:8px;align-items:center;font-size:17px">${heart(16, '#2563eb')} ${esc(first(who))}'s local favorites</h2>${wf.map((s, i) => `<div class="row" style="gap:12px;padding:6px 0">${spotThumb(s)}<span style="flex:1;min-width:0"><b style="display:block;font-weight:600;font-size:15px">${esc(s.name)}</b><span class="mute" style="font-size:12px">${s.type ? esc(s.type) + ' · ' : ''}${esc(town(s) || s.address || '')}</span></span><button class="btn s" data-act="treatfav" data-id="${esc(who)}|${i}">Treat them</button></div>`).join('')}</div>` : ''}
  <form class="stack" data-form="search" style="gap:8px">
    <div class="row" style="gap:8px"><input name="q" type="search" class="search" placeholder="Search a local place" aria-label="Search a local place" maxlength="60" autocomplete="off" value="${esc(S.q)}" style="flex:1"><button class="btn">Search</button></div>
    <div style="position:relative">${pin}<input name="zip" class="search" style="background-image:none;width:100%;box-sizing:border-box" placeholder="${who && S.areaOn && !S.profiles[who].area ? `${esc(first(who))} hasn't added a city. Type one` : 'City or zip code'}" aria-label="City or zip code" autocomplete="postal-code" maxlength="40" value="${esc(S.zip)}"></div>
  </form>
  <button class="gift" style="width:100%;flex-direction:row;justify-content:center;gap:10px;padding:14px" aria-pressed="${!S.q && S.stype === 'any' && !!S.places}" data-act="stype" data-id="any">${ico('any', 22)}Browse all local shops</button>
  <div class="gifts">${QUICK.map(([k, l, amt, bg, icon]) => `<button class="gift" aria-pressed="${!S.q && S.stype === k}" data-act="stype" data-id="${k}">${ico(k)}<span style="line-height:1.2;text-align:center;margin-top:4px">${l}</span></button>`).join('')}</div>
  ${res ? `<div class="stack" id="places" style="gap:10px;scroll-margin-top:16px">${S.places?.length ? `<h2>${S.q ? 'Places' : QUICK.find(x => x[0] === S.stype)?.[1] || 'All local shops'}${S.zip ? ' near ' + esc(S.zip) : ''}</h2>` : ''}${res}</div>` : ''}
  </div>`;
}

// Picking your own local favorites reuses the place search, near you.
function vFavPick(res, pin) {
  const favs = favsOf(S.uid);
  return `<div class="stack">${header()}<h1>Your local favorites</h1>
  <p class="mute" style="margin:-6px 0 0;font-size:15px">Pick up to 5 local spots you love. Friends see them near your birthday. ${favs.length}/5 picked.</p>
  ${favs.length ? `<div style="display:flex;gap:8px;flex-wrap:wrap">${favs.map((s, i) => `<button data-act="unfav" data-id="${i}" class="pill" style="display:flex;gap:6px;align-items:center;background:#e8f0fe" aria-label="Remove ${esc(s.name)}">${heart(12, '#2563eb')}${esc(s.name)}<span aria-hidden="true" style="color:var(--mute)">✕</span></button>`).join('')}</div>` : ''}
  <button class="btn" data-act="favdone">${favs.length ? 'Done' : 'Maybe later'}</button>
  <form class="stack" data-form="search" style="gap:8px">
    <div class="row" style="gap:8px"><input name="q" type="search" class="search" placeholder="Search a local place" aria-label="Search a local place" maxlength="60" autocomplete="off" value="${esc(S.q)}" style="flex:1"><button class="btn">Search</button></div>
    <div style="position:relative">${pin}<input name="zip" class="search" style="background-image:none;width:100%;box-sizing:border-box" placeholder="City or zip code" aria-label="City or zip code" autocomplete="postal-code" maxlength="40" value="${esc(S.zip)}"></div>
  </form>
  <div class="gifts">${QUICK.map(([k, l]) => `<button class="gift" aria-pressed="${!S.q && S.stype === k}" data-act="stype" data-id="${k}">${ico(k)}<span style="line-height:1.2;text-align:center;margin-top:4px">${l}</span></button>`).join('')}</div>
  ${res ? `<div class="stack" id="places" style="gap:10px;scroll-margin-top:16px">${res}</div>` : ''}</div>`;
}
// The menu: you at the top, then one tidy bar per section. Tap a bar to open it.
const IC = {
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8.5 3 8.5H3S6 15 6 8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/>',
  pay: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  group: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 20a6 6 0 0 0-2.5-5"/>',
  add: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6"/>',
  pass: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  heart: '<path d="M12 21s-7.5-4.6-9.6-9.4C.9 8.1 3 4.5 6.6 4.5c2.1 0 3.6 1.2 4.4 2.5h2c.8-1.3 2.3-2.5 4.4-2.5 3.6 0 5.7 3.6 4.2 7.1C19.5 16.4 12 21 12 21z"/>',
  gift: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8c-2-4-6-4-6-1.5S9 8 12 8zm0 0c2-4 6-4 6-1.5S15 8 12 8z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  receipt: '<path d="M5 2h14v20l-3-2-2 2-2-2-2 2-2-2-3 2Z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
};
const icon = k => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2563eb" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none">${IC[k]}</svg>`;
const badge = (t, red) => `<span style="min-width:22px;height:22px;padding:0 8px;box-sizing:border-box;border-radius:11px;background:${red ? '#dc2626' : 'var(--soft)'};color:${red ? '#fff' : 'var(--ink)'};font-size:12px;font-weight:700;line-height:22px;text-align:center;white-space:nowrap">${t}</span>`;
const barStyle = 'display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;padding:14px 16px;text-decoration:none;color:inherit;font:600 15px Inter,sans-serif';
function bar(key, ic, label, right, body) {
  const open = !!S.meOpen?.[key];
  return `<div id="bar-${key}" style="border:1px solid var(--line);border-radius:16px;overflow:hidden"><button data-act="mebar" data-id="${key}" aria-expanded="${open}" style="all:unset;cursor:pointer;${barStyle}">${icon(ic)}<span style="flex:1;text-align:left">${label}</span>${right || ''}<span aria-hidden="true" style="color:var(--mute);font-size:20px;transition:transform .15s;transform:rotate(${open ? 90 : 0}deg)">›</span></button>${open ? `<div class="stack" style="gap:10px;padding:4px 16px 16px">${body}</div>` : ''}</div>`;
}
const linkBar = (href, id, ic, label, right) => `<a href="${href}" id="${id}" style="border:1px solid var(--line);border-radius:16px;${barStyle}">${icon(ic)}<span style="flex:1">${label}</span>${right || ''}<span aria-hidden="true" style="color:var(--mute);font-size:20px">›</span></a>`;
const rowLine = (main, sub, btn) => `<div class="row" style="gap:10px"><span style="flex:1;font-size:14px">${main}${sub ? `<br><span class="mute" style="font-size:12px">${sub}</span>` : ''}</span>${btn || ''}</div>`;
function vMe() {
  const me = S.profiles[S.uid], sent = Object.values(S.gifts).filter(g => g.from === S.uid), got = Object.values(S.gifts).filter(g => g.to === S.uid);
  const reached = new Set(sent.map(g => g.to)).size, nn = S.notesOn ? unread() : 0;
  const turn = waitingChain(), asks = Object.values(S.friends).filter(f => f.status === 'pending' && f.incoming);
  const pots = S.potsOff ? [] : openPots(), sch = scheduled(), owe = S.payOn ? toPay() : [], favs = favsOf(S.uid);
  const oweTotal = owe.reduce((a, o) => a + o.amount * 100 + feeOf(o.amount), 0);
  const pic = S.photoOn ? (photo(S.uid)
      ? `<button data-act="photomenu" aria-label="Photo options" aria-expanded="${!!S.photoMenu}" style="all:unset;cursor:pointer;position:relative;border-radius:50%">${av(S.uid, 72)}<span aria-hidden="true" style="position:absolute;right:-2px;bottom:-2px;width:26px;height:26px;border-radius:50%;background:var(--vio);color:#fff;display:grid;place-items:center;font-size:13px;border:2px solid #fff">✎</span></button>`
      : `<label for="photo" title="Add a photo" style="cursor:pointer;position:relative">${av(S.uid, 72)}<span aria-hidden="true" style="position:absolute;right:-2px;bottom:-2px;width:26px;height:26px;border-radius:50%;background:var(--vio);color:#fff;display:grid;place-items:center;font-size:15px;border:2px solid #fff">+</span></label>`) + '<input id="photo" type="file" accept="image/*" hidden>' : av(S.uid, 72);
  let h = `<div class="stack">${header()}
  <div class="row" style="gap:14px">${pic}<div style="min-width:0"><h1 style="font-size:26px">${esc(me.name)}</h1><p class="mute" style="margin:2px 0 0;font-size:13px;overflow:hidden;text-overflow:ellipsis">${me.username ? '@' + esc(me.username) + ' · ' : ''}${esc(S.email)}</p><p class="mute" style="margin:2px 0 0;font-size:13px">${reached} ${reached === 1 ? 'person' : 'people'} remembered · ${got.length} ${got.length === 1 ? 'gift' : 'gifts'} received</p></div></div>
  ${S.photoMenu && photo(S.uid) ? `<div class="row" style="gap:8px"><label for="photo" class="btn line s" style="border-color:#d1d5db;color:var(--ink);cursor:pointer;display:inline-grid;place-items:center">Change photo</label><button class="btn ghost s" data-act="nophoto">Remove photo</button></div>` : ''}
  <div class="stack" style="gap:10px">`;
  if (S.notesOn) h += linkBar('#notes', 'menunotes', 'bell', 'Notifications', nn ? badge(`${nn > 9 ? '9+' : nn} new`, true) : '');
  h += linkBar('#wallet', 'menugifts', 'gift', 'My gifts', (() => { const n = got.filter(g => !giftDone(g)).length; return n ? badge(n) : ''; })());
  h += linkBar('#history', 'menuhistory', 'receipt', 'Transactions', '');
  if (owe.length) h += bar('pay', 'pay', 'To pay', badge(`${owe.length} · ${usd(oweTotal)}`, true), owe.map(o => rowLine(esc(o.label), '', `<button class="btn s" data-act="pay" data-kind="${o.kind}" data-id="${esc(o.id)}">Pay ${totalOf(o.amount)}</button>`)).join(''));
  if (asks.length) h += bar('asks', 'add', 'Friend requests', badge(asks.length, true), asks.map(f => rowLine(`<b style="font-weight:600">${esc(f.name)}</b>`, `${f.username ? '@' + esc(f.username) + ' · ' : ''}wants to be friends`, `<button class="btn s" data-act="befriend" data-id="${esc(f.uid)}">Accept</button><button class="btn ghost s" data-act="unfriend" data-id="${esc(f.uid)}">Decline</button>`)).join(''));
  if (turn) h += bar('turn', 'pass', 'Your turn to pass it on', badge(1, true), `<p style="margin:0;font-size:14px">${esc(first(turn.at(-1).from))} sent you a gift. Send one to someone else.</p>${chainLine(turn, true)}<button class="btn" data-act="send" data-chain="${esc(turn[0].chain)}">Pass it on</button>`);
  if (sch.length) h += bar('sched', 'cal', 'Scheduled gifts', badge(sch.length), sch.map(g => rowLine(`${esc(giftLabel(g))} for <b style="font-weight:600">${esc(first(g.to))}</b>`, `Arrives ${esc(dayLabel(g.due))}${g.paid ? ' · Paid ✓' : ''}`, g.paid ? '' : `<button class="btn ghost s" data-act="unsched" data-id="${esc(g.id)}">Cancel</button>`)).join(''));
  if (pots.length) h += bar('pots', 'group', 'Group gifts', badge(pots.length), pots.map(vPot).join(''));
  if (S.favsOn) h += bar('favs', 'heart', 'Your local favorites', favs.length ? badge(`${favs.length}/5`) : '', `<p class="mute" style="margin:0;font-size:14px">The local spots you love. Friends see them when your birthday comes up.</p>${favs.map((sp, i) => `<div class="row" style="gap:12px">${spotThumb(sp)}<span style="flex:1;min-width:0"><b style="display:block;font-weight:600;font-size:15px">${esc(sp.name)}</b><span class="mute" style="font-size:12px">${sp.type ? esc(sp.type) + ' · ' : ''}${esc(town(sp) || sp.address || '')}</span></span><button data-act="unfav" data-id="${i}" aria-label="Remove ${esc(sp.name)}" style="all:unset;cursor:pointer;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;color:var(--mute)">✕</button></div>`).join('')}${favs.length < 5 ? `<button class="btn ${favs.length ? 'line ' : ''}s" style="align-self:flex-start" data-act="favmode">${favs.length ? 'Add another' : 'Pick your favorites'}</button>` : ''}`);
  h += bar('details', 'user', 'Your details', '', profileForm(me, false));
  if (!S.pp?.live) h += bar('setup', 'gear', 'Payment setup', '', `<p class="mute" style="margin:0;font-size:14px">Tests the Venmo/PayPal settings and shows which one needs fixing. Keys are never shown.</p><button class="btn line s" style="align-self:flex-start" data-act="paycheck">Check payment setup</button>${S.checks ? `<div class="list">${S.checks.map(c => `<div class="row" style="align-items:flex-start;gap:10px;padding:10px 0"><span aria-hidden="true" style="font-size:18px">${c.ok ? '✅' : '❌'}</span><div style="flex:1"><b style="display:block;font-weight:600;font-size:14px">${esc(c.item)}</b><span class="mute" style="font-size:13px;word-break:break-word">${esc(c.detail)}</span></div></div>`).join('')}</div>` : ''}`);
  return h + `</div><button class="btn ghost" data-act="signout">Sign out</button>
  <p class="mute" style="font-size:12px">Early version. People in your circles can see your name, birthday, claims and gifts.</p></div>`;
}
// "Now" or "On their birthday": pay today, it arrives on the day.
function whenPick(c) {
  if (!S.schedOn || c.group || !c.to) return '';
  const n = nextB(S.profiles[c.to]?.birthday);
  if (!n || n.days < 2) { c.later = false; return ''; }
  return `<div><label>When</label><div class="two"><button type="button" class="pill" style="height:44px" aria-pressed="${!c.later}" data-act="when" data-id="0">Now</button><button type="button" class="pill" style="height:44px" aria-pressed="${!!c.later}" data-act="when" data-id="1">On their birthday · ${MON[n.dt.getMonth()]} ${n.dt.getDate()}</button></div>
    ${c.later ? `<p class="mute" style="margin:8px 0 0;font-size:13px">Set it and forget it. ${esc(first(c.to))} gets it the morning of their birthday, and your circle hears about it then.</p>` : ''}</div>`;
}
function localPick(c) {
  const sp = c.spot || {name: 'a local spot', address: ''}, card = !!sp.product;
  const lo = card ? sp.min : 1, hi = card ? sp.max : 500, amts = card ? [...new Set([sp.min, ...AMOUNTS.filter(v => v > sp.min && v < sp.max), ...(sp.max <= 100 ? [sp.max] : [100])])].slice(0, 6) : AMOUNTS;
  if (card) c.group = false;
  return `<div class="card row" style="background:#e8f5ec;color:#166534">${card && sp.image ? `<img src="${esc(sp.image)}" alt="" style="width:48px;height:48px;object-fit:contain;border-radius:10px;background:#fff">` : ''}<div><p class="tag" style="font-size:11px">${card ? 'Gift card' : 'Money to spend at'}</p><h2 style="margin-top:4px">${esc(sp.name)}</h2><p style="margin:2px 0 0;font-size:13px">${card ? `$${lo} to $${hi}. A real card they can use right away.` : esc(sp.address)}</p></div></div>
    ${S.potsOff || card ? '' : `<div><label>Who's giving?</label><div class="two"><button type="button" class="pill" style="height:44px" aria-pressed="${!c.group}" data-act="group" data-id="0">Just me</button><button type="button" class="pill" style="height:44px" aria-pressed="${!!c.group}" data-act="group" data-id="1">With friends</button></div></div>`}
    <div><label for="ga">${c.group ? 'You add' : 'Amount'}</label><div class="pills" style="margin-bottom:10px">${amts.map(v => `<button type="button" class="pill" aria-pressed="${+c.amount === v}" data-act="amt" data-id="${v}">$${v}</button>`).join('')}</div>
    <input id="ga" name="amount" type="number" inputmode="numeric" min="${lo}" max="${hi}" step="1" required value="${esc(c.amount || '')}" aria-label="Amount in dollars"></div>`;
}
function vChip(c) {
  const p = S.pots[c.pot]; if (!p) return '';
  const total = potTotal(p.id), me = S.chips[p.id + '_' + S.uid];
  return `<div class="sheet" data-act="sheetbg"><form class="stack" data-form="chip" role="dialog" aria-modal="true" aria-label="Add money">
    <div class="row" style="justify-content:space-between"><h2 style="font-size:22px">Add money for ${esc(first(p.to))}</h2><button type="button" class="btn ghost s" data-act="cancel">Cancel</button></div>
    <div class="card" style="background:#e8f5ec;color:#166534"><p class="tag" style="font-size:11px">Money to spend at</p><h2 style="margin-top:4px">${esc(p.spot?.name || 'a local spot')}</h2><p style="margin:2px 0 0;font-size:13px">$${total} added so far</p></div>
    <div><label for="ga">How much?</label><div class="pills" style="margin-bottom:10px">${AMOUNTS.map(v => `<button type="button" class="pill" aria-pressed="${+c.amount === v}" data-act="amt" data-id="${v}">$${v}</button>`).join('')}</div>
    <input id="ga" name="amount" type="number" inputmode="numeric" min="1" max="500" step="1" required value="${esc(c.amount || '')}" aria-label="Amount in dollars"></div>
    <div><label for="gn">Add a line for the card</label><input id="gn" name="note" maxlength="140" placeholder="${(b => b && b.days <= 14 ? 'Happy birthday!' : 'Thinking of you!')(nextB(S.profiles[p.to]?.birthday))}" value="${esc(c.note || '')}"></div>
    <p class="mute" style="margin:0">Early version: no money changes hands yet. This is a promise you make good on.</p>
    <button class="btn">${me ? 'Update' : 'Add money'}</button>${me ? `<button type="button" class="btn ghost" data-act="unchip" data-id="${esc(p.id)}">Take my money back</button>` : ''}</form></div>`;
}
// Who you can invite to a group gift: your friends and people in your circles, not the birthday person.
function myPeople(skip) {
  const mine = new Set(myCircles()), ids = new Set(friendIds());
  for (const m of Object.values(S.members)) if (mine.has(m.circle)) ids.add(m.uid);
  ids.delete(S.uid); ids.delete(skip);
  return [...ids].filter(u => S.profiles[u]).map(uid => ({uid, name: S.profiles[uid].name || 'Someone', username: S.profiles[uid].username || ''})).sort((a, b) => a.name.localeCompare(b.name));
}
function inviteable(p) {
  const st = uid => uid === p.by || S.chips[p.id + '_' + uid] ? 'in' : S.invites[p.id]?.[uid] ? 'invited' : '';
  return myPeople(p.to).map(x => ({...x, st: st(x.uid)})).sort((a, b) => !!a.st - !!b.st);
}
// The list of people with a checkbox each, and a search box when it's long.
function pickList(list, picked, maxH) {
  const pic = x => { const ph = photo(x.uid); return `<span style="width:40px;height:40px;flex:none;border-radius:50%;overflow:hidden;background:#e8f0fe;color:#2563eb;display:grid;place-items:center;font-weight:700">${ph ? `<img src="${esc(ph)}" alt="" style="width:100%;height:100%;object-fit:cover">` : esc((x.name.match(/[A-Za-z0-9]/) || ['?'])[0].toUpperCase())}</span>`; };
  return `${list.length > 6 ? `<input type="search" id="invq" placeholder="Search your friends" aria-label="Search your friends" autocomplete="off">` : ''}
    <div class="stack" id="invlist" style="gap:0;max-height:${maxH};overflow:auto">${list.map(x => `<label class="row" data-name="${esc((x.name + ' ' + x.username).toLowerCase())}" style="gap:12px;padding:10px 2px;border-bottom:1px solid #e5e7eb;cursor:${x.st ? 'default' : 'pointer'};font-weight:400;margin:0">${pic(x)}<span style="flex:1;min-width:0"><b style="display:block;font-weight:600">${esc(x.name)}</b>${x.username ? `<span class="mute" style="font-size:12px">@${esc(x.username)}</span>` : ''}</span>${x.st ? `<span class="mute" style="font-size:13px">${x.st === 'in' ? (x.inLabel || 'In the gift') : 'Invited ✓'}</span>` : `<input type="checkbox" name="who" value="${esc(x.uid)}"${picked?.has(x.uid) ? ' checked' : ''} style="width:22px;height:22px">`}</label>`).join('')}</div>
    <p class="mute" id="invnone" hidden style="margin:0">No one by that name.</p>`;
}
function vInvite(c) {
  if (c.circle) {
    const ci = S.circles[c.circle]; if (!ci) return '';
    const inIt = uid => S.members[c.circle + '_' + uid], waiting = uid => (S.circleInvites || []).some(i => i.circle === c.circle && i.user_id === uid);
    const list = friendIds().map(uid => ({uid, name: S.profiles[uid].name || 'Someone', username: S.profiles[uid].username || '', st: inIt(uid) ? 'in' : waiting(uid) ? 'invited' : '', inLabel: 'In the circle'})).sort((a, b) => !!a.st - !!b.st || a.name.localeCompare(b.name));
    const open = list.filter(x => !x.st).length;
    return `<div class="sheet" data-act="sheetbg"><form class="stack" data-form="invite" role="dialog" aria-modal="true" aria-label="Invite friends" style="gap:12px">
    <div class="row" style="justify-content:space-between"><h2 style="font-size:22px">Invite to ${esc(ci.name)}</h2><button type="button" class="btn ghost s" data-act="cancel">Cancel</button></div>
    <p class="mute" style="margin:-6px 0 0;font-size:14px">They get a notification and choose to join. Everyone in the circle sees each other's birthdays.</p>
    ${list.length ? pickList(list, null, '46vh') : `<p class="mute" style="margin:8px 0">Add friends first, then you can invite them here. Or send the code ${esc(ci.code)}.</p>`}
    ${open ? `<button class="btn" id="invgo" disabled>Send invites</button>` : list.length ? `<p class="mute" style="margin:0">All your friends are in or invited.</p>` : `<a class="btn line" href="#circle" style="display:grid;place-items:center;text-decoration:none">Find friends</a>`}</form></div>`;
  }
  const p = S.pots[c.pot]; if (!p) return '';
  const list = inviteable(p), open = list.filter(x => !x.st).length;
  return `<div class="sheet" data-act="sheetbg"><form class="stack" data-form="invite" role="dialog" aria-modal="true" aria-label="Invite friends" style="gap:12px">
    <div class="row" style="justify-content:space-between"><h2 style="font-size:22px">Invite friends</h2><button type="button" class="btn ghost s" data-act="cancel">Cancel</button></div>
    <p class="mute" style="margin:-6px 0 0;font-size:14px">They can add money to ${esc(first(p.to))}'s gift at ${esc(p.spot?.name || 'a local spot')}. ${esc(first(p.to))} won't see it until it's sent.</p>
    ${list.length ? pickList(list, null, '46vh') : `<p class="mute" style="margin:8px 0">Add friends first, then you can invite them here.</p>`}
    ${open ? `<button class="btn" id="invgo" disabled>Send invites</button>` : list.length ? `<p class="mute" style="margin:0">Everyone you know is already in.</p>` : `<a class="btn line" href="#circle" style="display:grid;place-items:center;text-decoration:none">Find friends</a>`}</form></div>`;
}
function groupPick(c) {
  const them = c.to ? first(c.to) : 'They', their = them === 'They' ? 'their' : them + "'s";
  if (!S.invitesOn) return `<p class="mute" style="margin:0">${esc(them === 'They' ? 'Their' : them + "'s")} friends see it on their Home screen and can add money. ${esc(them)} won't see it until you send it.</p>`;
  const list = myPeople(c.to), open = c.open || 'friends';
  const opt = (v, title, sub) => `<label style="flex:1;display:flex;gap:8px;align-items:flex-start;padding:10px 12px;border:1.5px solid var(--line);border-radius:14px;cursor:pointer;font-weight:400;margin:0" class="openopt"><input type="radio" name="open" value="${v}"${open === v ? ' checked' : ''} data-act="openpick" style="width:18px;height:18px;flex:none;margin:2px 0 0;padding:0;accent-color:var(--vio)"><span><b style="display:block;font-weight:600;font-size:14px">${title}</b><span class="mute" style="font-size:12px;line-height:1.35">${sub}</span></span></label>`;
  return `<div class="stack" style="gap:8px">${S.potOpenOn ? `<label style="margin:0">Who can see it and add money?</label><div class="row" style="gap:8px;align-items:stretch">${opt('friends', 'Open to everyone', `All of ${esc(their)} friends, plus anyone you invite`)}${opt('invited', 'Invite only', 'Only the friends you invite')}</div>` : ''}
    <label style="margin:${S.potOpenOn ? '6px' : '0'} 0 0">Invite friends to add money</label>
    ${list.length ? pickList(list, c.invite, '34vh') : `<p class="mute" style="margin:0">Add friends first, then you can invite them. You can also invite people later.</p>`}
    <p class="mute" style="margin:0;font-size:13px">The people you pick get an invite. ${esc(them)} won't see it until you send it.</p></div>`;
}
function vSheet() {
  const c = S.compose; if (!c) return '';
  if (c.mode === 'chip') return vChip(c);
  if (c.mode === 'invite') return vInvite(c);
  if (c.mode === 'payat') return vPayAt(c);
  const ps = people(), kind = c.kind || 'coffee';
  return `<div class="sheet" data-act="sheetbg"><form class="stack" data-form="gift" role="dialog" aria-modal="true" aria-label="Send a gift">
    <div class="row" style="justify-content:space-between"><h2 style="font-size:22px">${c.chain ? 'Pass it on' : 'Send a gift'}</h2><button type="button" class="btn ghost s" data-act="cancel">Cancel</button></div>
    <div><label for="gt">To</label><select id="gt" name="to" required><option value="">Choose someone</option>${ps.map(p => `<option value="${esc(p.uid)}"${p.uid === c.to ? ' selected' : ''}>${esc(nm(p.uid))} · ${esc(when(p.n))}</option>`).join('')}</select></div>
    ${kind === 'local' ? localPick(c) : `<div><label>Gift</label><div class="gifts">${GIFTS.filter(g => g[0] !== 'flowers').map(g => `<button type="button" class="gift" aria-pressed="${g[0] === kind}" data-act="kind" data-kind="${g[0]}">${g[1]}<small>${g[2] || 'you choose'}</small></button>`).join('')}</div></div>`}
    ${kind === 'custom' ? `<div><label for="gl">What is it?</label><input id="gl" name="label" required maxlength="60" placeholder="Concert tickets, a new mug…" value="${esc(c.label || '')}"></div>` : ''}
    ${c.group ? groupPick(c) : ''}
    ${whenPick(c)}
    <div><label for="gn">Note</label><textarea id="gn" name="note" maxlength="280" placeholder="Thinking of you!">${esc(c.note || '')}</textarea></div>
    <p class="mute" style="margin:0">${c.spot?.product && S.cardsOn ? `You'll pay with ${payWays()} next.${feeNote()} Then they get a real ${esc(c.spot.name)} gift card.` : S.payOn && kind === 'local' ? `You'll pay with ${payWays()} next.${feeNote()}` : 'Early version: no money changes hands yet. This is a promise you make good on.'}</p>
    <button class="btn">${c.chain ? 'Pass it on' : c.group ? (c.invite?.size && S.invitesOn ? `Start group gift · invite ${c.invite.size}` : 'Start group gift') : 'Send'}</button></form></div>`;
}
function render() {
  const navTab = S.open ? 'home' : S.tab;
  document.querySelectorAll('nav a').forEach(a => { if (a.dataset.tab === navTab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.querySelector('.navsend')?.classList.toggle('on', navTab === 'shop');
  const v = $('#view');
  $('nav').hidden = true;
  if (S.failed) { v.innerHTML = `<div class="stack"><div class="row" style="gap:10px">${logo()}<h1 style="font-size:24px;white-space:nowrap">Wevalla</h1></div><div class="card"><h2>Something went wrong</h2><p class="mute">${esc(S.failed)}</p></div></div>`; return; }
  if (!sb) return;
  if (!S.uid) { v.innerHTML = vSignIn(); return; }
  if (!S.loaded) return;
  const me = S.profiles[S.uid];
  // Keep what someone is typing when the screen redraws (new data arrives in the background).
  const typed = [...v.querySelectorAll('form[data-form] [name][data-dirty]')].map(e => ({f: e.form.dataset.form, n: e.name, def: e.defaultValue, val: e.value, focus: e === document.activeElement, a: e.selectionStart, b: e.selectionEnd}));
  if (!me?.name) { v.innerHTML = vOnboard(); keepTyped(v, typed); return; }
  if (S.areaOn && !areaOk(String(me.area || '').trim())) { v.innerHTML = vNeedArea(); keepTyped(v, typed); return; }
  $('nav').hidden = false;
  const g = S.open && S.gifts[S.open];
  const cl = $('#chatlog'), stick = !cl || cl.scrollHeight - cl.scrollTop - cl.clientHeight < 80, clTop = cl?.scrollTop, clFor = cl?.dataset.c;
  v.innerHTML = g ? vGift(g) : S.tab === 'circle' ? vCircle() : S.tab === 'shop' ? vShop() : S.tab === 'me' ? vMe() : S.tab === 'wallet' ? vWallet() : S.tab === 'history' ? vHistory() : S.tab === 'notes' ? vNotes() : S.tab === 'party' ? vParty() : vHome();
  keepTyped(v, typed);
  const nl = $('#chatlog'); if (nl) nl.scrollTop = stick || clFor !== nl.dataset.c ? nl.scrollHeight : clTop;
  if (nl && S.toChat) { S.toChat = false; setTimeout(() => { const r = $('#chatlog')?.closest('.card')?.getBoundingClientRect(); if (r) scrollBy(0, Math.max(r.bottom - (innerHeight - 100), Math.min(0, r.top - 80))); }, 60); }
  $('#sheet').innerHTML = vSheet();
}
function keepTyped(v, typed) {
  for (const t of typed) {
    const e = v.querySelector(`form[data-form="${t.f}"] [name="${t.n}"]`);
    if (!e || e.defaultValue !== t.def) continue; // the app changed this field on purpose
    e.value = t.val; e.dataset.dirty = '1';
    if (t.focus) { e.focus(); try { e.setSelectionRange(t.a, t.b); } catch (_) {} }
  }
}
document.addEventListener('input', e => {
  if (e.target.id === 'invq') { const q = e.target.value.trim().toLowerCase(); let shown = 0; document.querySelectorAll('#invlist [data-name]').forEach(l => { const ok = !q || l.dataset.name.includes(q); l.style.display = ok ? '' : 'none'; shown += ok; }); $('#invnone').hidden = shown > 0; return; } if (e.target.closest?.('#view form[data-form]') && e.target.name) e.target.dataset.dirty = '1'; });

/* ---------- actions ---------- */
async function claim(uid) {
  const n = nextB(S.profiles[uid]?.birthday); if (!n) return;
  const k = uid + '_' + n.year;
  if (S.claims[k]) return flash(`${first(S.claims[k].by)} already has ${first(uid)}.`);
  await act(sb.from('claims').insert({target: uid, year: n.year, by_user: S.uid}), `You've got ${first(uid)}. Your circle can see it's covered.`);
}
async function searchPlaces(more) {
  if (!S.q && !S.zip) { S.searchErr = 'Type a business name, or a zip code to see what is nearby.'; render(); return; }
  if (S.zip && !AREA.test(S.zip)) { S.searchErr = 'Enter a zip code or city.'; render(); return; }
  if (more && (!S.next || S.loadingMore)) return;
  if (more) S.loadingMore = true; else { S.searching = true; S.searchErr = ''; S.next = null; S.loadingMore = false; }
  render();
  const mine = S.searchSeq = (S.searchSeq || 0) + 1; // only the newest search may change the results
  try {
    const {data: {session}} = await sb.auth.getSession();
    const r = await fetch(`/api/places?zip=${encodeURIComponent(S.zip)}&type=${encodeURIComponent(S.stype)}&q=${encodeURIComponent(S.q)}${more ? '&page=' + encodeURIComponent(S.next) : ''}`, {headers: {Authorization: 'Bearer ' + (session?.access_token || '')}});
    const j = await r.json().catch(() => ({}));
    if (mine !== S.searchSeq) return;
    if (more) {
      S.loadingMore = false; S.next = r.ok ? j.next || null : null;
      if (!r.ok) { flash('Could not load more. Search again.'); render(); return; }
      const have = new Set((S.places || []).map(p => p.place_id));
      S.places = [...(S.places || []), ...(j.places || []).filter(p => !have.has(p.place_id))]; S.hidden = (S.hidden || 0) + (j.hidden || 0);
      render(); return;
    }
    if (!r.ok) { S.searchErr = j.error || 'Search failed. Try again.'; S.places = null; }
    else {
      S.places = j.places || []; S.hidden = j.hidden || 0; S.next = j.next || null;
      // Only local businesses: a chain's name gets a friendly note instead of results.
      if (j.chain) { S.places = null; S.searchErr = `Wevalla only lists local, independent businesses, so ${S.q} isn't here. Try a local spot near them instead.`; }
    }
  } catch (_) { if (mine !== S.searchSeq) return; if (more) { S.loadingMore = false; flash('Could not load more. Check your connection.'); render(); return; } S.searchErr = 'Search failed. Check your connection.'; S.places = null; }
  S.searching = false; render();
}
function keep() {
  const f = $('.sheet form'), c = S.compose; if (!f || !c) return;
  for (const k of ['to', 'note', 'label', 'amount']) if (f.elements[k]) c[k] = f.elements[k].value;
}
// Picking who it's for loads places near THEM. Never leave someone else's city or results on screen.
function pickFor(uid) {
  S.shopFor = uid;
  const area = uid && S.profiles[uid]?.area;
  S.q = ''; S.stype = 'any'; S.searchSeq = (S.searchSeq || 0) + 1; S.searching = false;
  if (area) { S.zip = area.replace(/[^A-Za-z0-9 ,.'-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40); searchPlaces(); return; }
  S.zip = ''; S.places = null;
  S.searchErr = uid ? `Type ${first(uid)}'s city or zip code above to see places near them.` : '';
  render();
  if (uid) setTimeout(() => document.querySelector('form[data-form=search] [name=zip]')?.focus(), 50);
}
/* ---------- profile photo ---------- */
// Shrink to a 400px square JPEG in the browser: small, fast, and it drops hidden details like location.
function squarePhoto(file) {
  return new Promise((ok, fail) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight), out = 400, c = document.createElement('canvas');
      c.width = c.height = out;
      c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, out, out);
      URL.revokeObjectURL(url);
      c.toBlob(b => b ? ok(b) : fail(new Error('image')), 'image/jpeg', 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('image')); };
    img.src = url;
  });
}
function removePhotoFile(url) {
  if (!url || !S.photoBase || !url.startsWith(S.photoBase)) return;
  sb.storage.from('avatars').remove([url.slice(S.photoBase.length)]).catch(() => {});
}
async function uploadPhoto(file) {
  if (!file) return;
  if (!/^image\//.test(file.type)) { flash('Choose a photo.'); return; }
  S.photoMenu = false; flash('Uploading your photo…');
  let blob;
  try { blob = await squarePhoto(file); } catch (_) { flash('That photo could not be opened. Try a JPG or PNG.'); return; }
  const path = `${S.uid}/${Date.now()}.jpg`, old = S.profiles[S.uid]?.avatar;
  const up = await sb.storage.from('avatars').upload(path, blob, {contentType: 'image/jpeg', upsert: false});
  if (up.error) { console.error(up.error); flash('The photo did not upload. Please try again.'); return; }
  const url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;
  if (await act(sb.from('profiles').update({avatar: url}).eq('id', S.uid), 'Looking good!')) removePhotoFile(old);
}
document.addEventListener('change', e => {
  if (e.target.name === 'who' && S.compose && S.compose.mode !== 'invite') { const set = S.compose.invite ||= new Set(); if (e.target.checked) set.add(e.target.value); else set.delete(e.target.value); const b = $('.sheet form[data-form=gift] button.btn:not([type=button])'); if (b) b.textContent = set.size ? `Start group gift · invite ${set.size}` : 'Start group gift'; return; }
  if (e.target.name === 'who') { const n = document.querySelectorAll('#invlist input[name=who]:checked').length, b = $('#invgo'); if (b) { b.disabled = !n; b.textContent = n ? `Send ${n} ${n === 1 ? 'invite' : 'invites'}` : 'Send invites'; } return; }
  if (e.target.id === 'photo') { uploadPhoto(e.target.files[0]); e.target.value = ''; }
  if (e.target.id === 'cphoto') { uploadCirclePhoto(e.target.dataset.id, e.target.files[0]); e.target.value = ''; }
  if (e.target.id === 'gt' && S.compose) { keep(); render(); }
});
const go = tab => { S.open = null; if (location.hash === '#' + tab) { S.tab = tab; render(); } else location.hash = tab; };
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const a = t.dataset.act, id = t.dataset.id;
  if (a === 'sheetbg' && e.target !== t) return;
  if (a === 'claim') claim(id);
  if (a === 'pushon') turnOnPush();
  if (a === 'hidecard' && homeIds(id).length) { store(HIDE_KEY(id), homeIds(id).join(',')); flash('Moved to your profile. Tap the menu (☰) to see it.'); render(); }
  if (a === 'pushlater') { store('hb-push-later', '1'); render(); }
  if (a === 'note') {
    const n = S.notes.find(x => String(x.id) === id); if (!n) return;
    if (n.kind === 'got' && n.gift && S.gifts[n.gift]) { S.open = n.gift; S.tab = 'home'; history.replaceState(null, '', '#home'); render(); scrollTo(0, 0); }
    else if (n.kind === 'got') go('wallet');
    else if (n.kind === 'chat') openChat(n.circle);
    else if (n.kind === 'circle') { go('home'); setTimeout(() => $('#circleinv')?.scrollIntoView({block: 'center'}), 80); }
    else if (n.kind === 'added' || n.kind === 'invited') { go('home'); setTimeout(() => document.querySelector(`[data-act=chip][data-id="${n.pot}"]`)?.closest('.card')?.scrollIntoView({block: 'center'}), 80); }
    else { go('shop'); pickFor(n.subject); scrollTo(0, 0); }
  }
  if (a === 'when') { keep(); S.compose.later = id === '1'; render(); }
  if (a === 'unsched') { const g = S.gifts[id]; if (g && confirm(`Cancel the gift scheduled for ${first(g.to)}?`) && await act(sb.from('gifts').delete().eq('id', id))) { delete S.gifts[id]; flash('Scheduled gift cancelled.'); render(); } }
  if (a === 'unclaim') { const n = nextB(S.profiles[id]?.birthday); await act(sb.from('claims').delete().eq('target', id).eq('year', n.year).eq('by_user', S.uid)); }
  if (a === 'party') { go('party'); return; }
  if (a === 'mebar') { S.meOpen = {...(S.meOpen || {}), [id]: !S.meOpen?.[id]}; render(); return; }
  if (a === 'photomenu') { S.photoMenu = !S.photoMenu; render(); return; }
  if (a === 'hidebday') { const l = (store('hb-hide-bday') || '').split(',').filter(Boolean); store('hb-hide-bday', [...l, id].slice(-60).join(',')); const who = S.profiles[id.split('_')[0]]; flash(`Hidden. ${who ? fn(who.name) + ' is' : 'They are'} still in Birthdays coming up.`); render(); return; }
  if (a === 'favmode') { startFavs(); return; }
  if (a === 'favlater') { store('hb-fav-later', '1'); render(); return; }
  if (a === 'favdone') { S.favMode = false; S.places = null; S.q = ''; S.zip = ''; S.searchErr = ''; S.meOpen = {...(S.meOpen || {}), favs: true}; go('me'); setTimeout(() => document.getElementById('bar-favs')?.scrollIntoView({block: 'center'}), 60); return; }
  if (a === 'addfav') {
    const p = S.places?.[+id], favs = favsOf(S.uid); if (!p) return;
    if (favs.length >= 5) { flash('You can pick up to 5. Remove one first.'); return; }
    if (favs.some(f => sameSpot(f, p))) return;
    await saveFavs([...favs, spotOf(p)], `${p.name} added to your favorites.`); return;
  }
  if (a === 'unfavp') { const p = S.places?.[+id]; if (p) await saveFavs(favsOf(S.uid).filter(f => !sameSpot(f, p)), 'Removed.'); return; }
  if (a === 'unfav') { const favs = favsOf(S.uid), x = favs[+id]; if (x) await saveFavs(favs.filter((_, i) => i !== +id), `${x.name} removed.`); return; }
  if (a === 'treatfav') { const [uid, i] = id.split('|'), sp = favsOf(uid)[+i]; if (sp) { S.compose = {to: uid, chain: '', kind: 'local', spot: {...sp}, amount: 20, ...(S.tab === 'shop' && S.wantGroup && !S.potsOff ? {group: true} : {})}; render(); } return; }
  if (a === 'seepot') { document.querySelector(`[data-act=chip][data-id="${id}"], [data-act=sendpot][data-id="${id}"]`)?.closest('.card')?.scrollIntoView({block: 'center', behavior: 'smooth'}); return; }
  if (a === 'circleact') { S.circleAct = S.circleAct === id ? '' : id; render(); setTimeout(() => document.querySelector(id === 'join' ? '#jc' : '#cn')?.focus(), 50); return; }
  if (a === 'groupgift') { S.favMode = false; S.wantGroup = true; go('shop'); return; }
  if (a === 'nogroup') { S.wantGroup = false; render(); return; }
  if (a === 'giftmode') { S.wantGroup = id === 'group'; render(); return; }
  if (a === 'send') {
    S.favMode = false;
    if (t.dataset.kind) { S.compose = {to: id || S.shopFor || '', chain: t.dataset.chain || '', kind: t.dataset.kind}; render(); }
    else { go('shop'); if (id && id !== S.shopFor) pickFor(id); scrollTo(0, 0); }
  }
  if (a === 'local') { const p = S.places?.[+id]; if (p) { S.compose = {to: S.shopFor || '', chain: '', kind: 'local', spot: {name: p.name, address: p.address, place_id: p.place_id, ...(p.type ? {type: p.type} : {}), ...(p.photo ? {photo: p.photo} : {})}, amount: (!S.q && QUICK.find(x => x[0] === S.stype)?.[2]) || 10, ...(S.wantGroup && !S.potsOff ? {group: true} : {})}; render(); } }
  if (a === 'amt') { keep(); S.compose.amount = +id; render(); }
  if (a === 'group') { keep(); S.compose.group = id === '1'; render(); }
  if (a === 'chip') { const me = S.chips[id + '_' + S.uid]; S.compose = {mode: 'chip', pot: id, amount: me?.amount || 20, note: me?.note || ''}; render(); }
  if (a === 'unchip') { if (await act(sb.from('chips').delete().eq('pot', id).eq('user_id', S.uid), 'Your money was taken back.')) { S.compose = null; render(); } }
  if (a === 'sendpot') { const p = S.pots[id], n = chipsOf(id).length, total = potTotal(id); if (p && await act(sb.rpc('send_pot', {p: id}))) pushNow(), flash(`Sent! ${first(p.to)} gets $${total} to spend at ${p.spot?.name || 'a local spot'}, from ${n} ${n === 1 ? 'person' : 'people'}.`); }
  if (a === 'circleedit') { S.circleEdit = S.circleEdit === id ? null : id; render(); if (S.circleEdit) setTimeout(() => $('#cen')?.focus(), 50); return; }
  if (a === 'mutechat') {
    const on = !S.muted.has(id), r = await sb.rpc('mute_circle', {c: id, mute: on});
    if (r.error) { console.error(r.error); flash('That did not work. Please try again.'); return; }
    if (on) S.muted.add(id); else S.muted.delete(id);
    flash(on ? `Muted. You won't get notifications from ${S.circles[id]?.name || 'this'} chat.` : `Unmuted. You'll get notifications from ${S.circles[id]?.name || 'this'} chat.`); render(); return;
  }
  if (a === 'msgsel') { S.msgSel = S.msgSel === +id ? null : +id; render(); return; }
  if (a === 'msgdel') {
    if (!confirm('Delete this message for everyone?')) return;
    const r = await sb.from('circle_messages').delete().eq('id', +id);
    if (r.error) { console.error(r.error); flash('Could not delete it. Please try again.'); return; }
    for (const k in S.msgs) S.msgs[k] = S.msgs[k].filter(m => m.id !== +id);
    S.msgSel = null; render(); return;
  }
  if (a === 'cnophoto') {
    const c = S.circles[id]; if (!c) return;
    const r = await sb.rpc('update_circle', {c: id, new_name: c.name, new_photo: null});
    if (r.error) { console.error(r.error); flash('Could not remove it. Please try again.'); return; }
    if (c.photo && c.photo.startsWith(S.photoBase + S.uid + '/')) removePhotoFile(c.photo);
    c.photo = null; flash('Group photo removed.'); await load(); return;
  }
  if (a === 'circleinvite') { S.compose = {mode: 'invite', circle: id}; render(); return; }
  if (a === 'cjoin' || a === 'cno') {
    t.disabled = true; const i = (S.circleInvites || []).find(x => x.circle === id && x.user_id === S.uid);
    const r = await sb.rpc('answer_circle_invite', {c: id, yes: a === 'cjoin'});
    if (r.error) { t.disabled = false; flash('That did not work. Try again.'); return; }
    await load(); if (a === 'cjoin') { S.circle = id; flash(`You joined ${i?.circle_name || 'the circle'}.`); go('circle'); } else { flash('No problem. Invite declined.'); render(); }
    return;
  }
  if (a === 'potinvite') { S.compose = {mode: 'invite', pot: id}; render(); return; }
  if (a === 'openpick') { if (S.compose) S.compose.open = t.value; return; }
  if (a === 'potopen') {
    const p = S.pots[id]; if (!p) return;
    const next = p.open === 'invited' ? 'friends' : 'invited';
    if (!confirm(next === 'invited' ? `Make this invite only? Only you, people you invite, and people who already added money will see it.` : `Open this to all of ${first(p.to)}'s friends? They'll see it and can add money.`)) return;
    const r = await sb.rpc('set_pot_open', {p: id, mode: next});
    if (r.error) { flash('Could not change it. Try again.'); return; }
    flash(next === 'invited' ? 'Now invite only.' : `Now open to all of ${first(p.to)}'s friends.`); await load(); return;
  }
  if (a === 'cancelpot') { const p = S.pots[id]; if (p && confirm(`Cancel the group gift for ${first(p.to)}? Everyone's parts are removed.`)) await act(sb.from('pots').delete().eq('id', id), 'Group gift canceled.'); }
  if (a === 'stype') {
    const zi = document.querySelector('form[data-form=search] [name=zip]'); if (zi) S.zip = zi.value.trim();
    S.stype = id !== 'any' && S.stype === id && !S.q && S.places && !S.searchErr ? 'any' : id; S.q = '';
    if (!S.zip) { S.places = null; S.searchErr = id === 'any' ? 'Add a city or zip code to browse local shops near them.' : `Add a city or zip code to see ${(QUICK.find(x => x[0] === id)?.[1] || 'places').toLowerCase()} spots near them.`; render(); document.querySelector('form[data-form=search] [name=zip]')?.focus(); return; }
    await searchPlaces(); document.getElementById('places')?.scrollIntoView({behavior: 'smooth', block: 'start'});
  }
  if (a === 'shopfor') { S.favMode = false; go('shop'); pickFor(id); }
  if (a === 'toplaces') { keep(); const to = S.compose.to; S.compose = null; go('shop'); pickFor(to || S.shopFor || ''); scrollTo(0, 0); }
  if (a === 'for') pickFor(id);
  if (a === 'circle') { S.circle = id; render(); }
  if (a === 'home') go('home');
  if (a === 'kind') { keep(); S.compose.kind = t.dataset.kind; render(); }
  if (a === 'cancel' || a === 'sheetbg') { S.compose = null; render(); }
  if (a === 'open') { S.open = id; render(); scrollTo(0, 0); }
  if (a === 'close') { S.open = null; render(); }
  if (a === 'thank') { const g = S.gifts[id]; await act(sb.rpc('thank_gift', {gift: id}), `Thanks sent to ${first(g.from)}.`); }
  if (a === 'copy') { const c = Object.values(S.circles).find(x => x.code === id); await shareLink(`Join ${c ? `"${c.name}"` : 'my circle'} on Wevalla`, inviteLink(id)); }
  if (a === 'befriend') { const f = S.friends[id]; await befriend(id, t.dataset.name || f?.name); }
  if (a === 'unfriend') { const f = S.friends[id]; const nmx = f?.name || nm(id); if (f?.status !== 'accepted' || confirm(`Remove ${nmx} as a friend?`)) await act(sb.from('friendships').delete().eq('a', S.uid < id ? S.uid : id).eq('b', S.uid < id ? id : S.uid), f?.status === 'accepted' ? 'Friend removed.' : 'Request removed.'); }
  if (a === 'moreplaces') { searchPlaces(true); return; }
  if (a === 'clearfind') { S.findQ = ''; S.found = null; render(); return; }
  if (a === 'copyadd') { const u = S.profiles[S.uid]?.username, l = S.myLink ? `${location.origin}/#friend-${S.myLink}` : `${location.origin}/#add-${u}`; await shareLink(`Let's be friends on Wevalla`, l); }
  if (a === 'delcircle') { const c = S.circles[id];
    if (c && confirm(`Delete the ${c.name} circle? Everyone in it is removed from it. Gifts already sent are kept.`)) {
      const r = await sb.from('circles').delete().eq('id', id).select('id');
      if (r.error || (Array.isArray(r.data) && !r.data.length)) { console.error(r.error); flash(r.error ? 'Could not delete it. Please try again.' : 'Deleting circles needs one more setup step (circle-delete.sql).'); }
      else { S.circle = null; flash(`${c.name} was deleted.`); await load(); } } }
  if (a === 'leavecircle') { const c = S.circles[id];
    if (c && confirm(`Leave the ${c.name} circle?`)) { if (await act(sb.from('members').delete().eq('circle_id', id).eq('user_id', S.uid), `You left ${c.name}.`)) { S.circle = null; render(); } } }
  if (a === 'pay') { const o = toPay().find(x => x.kind === t.dataset.kind && x.id === id); if (o) openPay(o); }
  if (a === 'paylater' || (a === 'paybg' && e.target === t)) { ST = null; closePay(); }
  if (a === 'stcard') { if (!ST) { flash('One moment, payments are still loading.'); return; } t.style.display = 'none'; $('#st-card').style.display = 'flex'; if (!ST.card) { ST.card = ST.elements.create('payment', {layout: 'tabs', wallets: {applePay: 'never', googlePay: 'never'}}); ST.card.mount('#st-el'); } return; }
  if (a === 'stpay') { if (!ST?.confirm) return; t.disabled = true; try { await ST.confirm(); } catch (err) { flash(err.message); } finally { t.disabled = false; } return; }
  if (a === 'paycheck') { t.disabled = true; try { const j = await payApi({action: 'check'}); S.checks = j.checks || [{ok: false, item: 'Check', detail: j.error || 'No answer'}]; } catch (err) { S.checks = [{ok: false, item: 'Check', detail: err.message}]; } render(); }
  if (a === 'nophoto') { S.photoMenu = false; const old = S.profiles[S.uid]?.avatar; if (await act(sb.from('profiles').update({avatar: null}).eq('id', S.uid), 'Photo removed.')) removePhotoFile(old); }
  if (a === 'payat') { S.compose = {mode: 'payat', key: id}; render(); return; }
  if (a === 'opennote') { S.compose = null; S.open = id; render(); scrollTo(0, 0); return; }
  if (a === 'giftsetup') { if (S.compose?.mode === 'payat') { S.compose.form = !S.compose.form; render(); setTimeout(() => $('[data-form=getcard]')?.scrollIntoView({block: 'start', behavior: 'smooth'}), 50); } return; }
  if (a === 'giftcard') { t.disabled = true; try { await walletApi({action: 'giftcard', balance: id}); await load(); flash('This gift’s card is on.'); } catch (err) { t.disabled = false; flash(err.message); } return; }
  if (a === 'reveal') { t.disabled = true; try { await showNumber(id); t.style.display = 'none'; } catch (err) { t.disabled = false; flash(err.message || 'Could not show the card number. Try again.'); } return; }
  if (a === 'undotests') { t.disabled = true; try { const j = await walletApi({action: 'undotests'}); S.testResult = null; flash(j.undone ? 'Test purchases undone. Your gift money is back.' : 'Nothing to undo.'); } catch (err) { flash(err.message); } await load(); return; }
  if (a === 'restart') { S.auth = 'start'; render(); }
  if (a === 'signout') { await sb.auth.signOut(); }
});
document.addEventListener('submit', async e => {
  const f = e.target, kind = f.dataset.form; if (!kind) return;
  e.preventDefault();
  const btn = f.querySelector('button:not([type=button])'); if (btn) btn.disabled = true;
  try {
    if (kind === 'signin') {
      S.email = f.email.value.trim();
      const r = await sb.auth.signInWithOtp({email: S.email, options: {emailRedirectTo: location.origin + '/'}});
      if (r.error) flash(r.error.message || 'Could not send the link. Try again.'); else S.auth = 'sent';
    }
    if (kind === 'invite') {
      const who = [...f.querySelectorAll('input[name=who]:checked')].map(x => x.value), p = S.pots[S.compose?.pot];
      if (S.compose?.circle && who.length) {
        const r = await sb.rpc('invite_to_circle', {c: S.compose.circle, people: who});
        if (r.error) { console.error(r.error); flash('The invites did not send. Please try again.'); return; }
        S.compose = null; pushNow(); flash(who.length === 1 ? `Invited ${first(who[0])}. They'll get a notification.` : `Invited ${who.length} friends. They'll get a notification.`); await load(); return;
      }
      if (!who.length || !p) return;
      const r = await sb.rpc('invite_to_pot', {p: p.id, people: who});
      if (r.error) { console.error(r.error); flash('The invites did not send. Please try again.'); return; }
      S.compose = null; pushNow();
      flash(who.length === 1 ? `Invited ${first(who[0])}.` : `Invited ${who.length} friends.`);
      await load();
    }
    if (kind === 'getcard') {
      const v = n => f.elements[n].value.trim();
      const btn = f.querySelector('button:not([type=button])'); if (btn) btn.disabled = true;
      try { await walletApi({action: 'card', balance: v('balance'), first: v('first'), last: v('last'), line1: v('line1'), city: v('city'), state: v('state'), zip: v('zip'), phone: v('phone'), agree: f.elements.agree.checked}); }
      catch (err) { if (btn) btn.disabled = false; throw err; }
      if (S.compose?.mode === 'payat') S.compose.form = false;
      await load(); flash('This gift’s card is on.');
    }
    if (kind === 'testtap') {
      const c = S.compose, sh = balShops().find(x => x.key === c?.key); if (!sh) return;
      const amt = Number(f.elements.amount.value), where = f.elements.where?.value || '';
      const shop = where === 'chain' ? {name: 'WALMART SUPERCENTER', mcc: '5411'} : where === 'other' ? {name: 'CORNER BAKERY SHOP', mcc: '5462'} : {name: sh.name, city: cityIn(sh.spot.address), zip: zipIn(sh.spot.address)};
      const j = await walletApi({action: 'simulate', gift: sh.key, ...shop, amount: amt});
      await load();
      if (S.compose === c) { c.result = {approved: j.approved, text: j.text, amount: money2(amt), where: where === 'chain' ? 'Walmart' : where === 'other' ? 'a different shop' : sh.name}; c.amt = amt; render(); }
    }
    if (kind === 'area') {
      const area = f.elements.area.value.trim();
      if (!areaOk(area)) { flash(AREA_MSG); f.elements.area.focus(); return; }
      const r = await sb.from('profiles').update({area}).eq('id', S.uid);
      if (r.error) { flash('Could not save. Try again.'); return; }
      S.profiles[S.uid] = {...S.profiles[S.uid], area}; flash('Thanks! You\'re all set.'); render(); return;
    }
    if (kind === 'profile') {
      const name = f.elements.name.value.trim(); if (!name) return;
      const me = S.profiles[S.uid], row = {id: S.uid, name, birthday: bdayLocked(me) ? me.birthday : `${f.m.value}-${f.d.value}`};
      if (S.areaOn) { const area = f.elements.area.value.trim(); if (!areaOk(area)) { flash(AREA_MSG); f.elements.area.focus(); return; } row.area = area; }
      if (S.friendsOff) { await act(sb.from('profiles').upsert(row), 'Saved.'); return; }
      const typed = (f.elements.username?.value || '').trim().replace(/^@/, '').toLowerCase();
      if (typed && !/^[a-z0-9_.]{3,20}$/.test(typed)) { flash('Usernames are 3 to 20 letters, numbers, _ or .'); return; }
      for (let i = 0; i < 4; i++) {
        row.username = typed || (slug(name) + (i ? Math.floor(100 + Math.random() * 900) : ''));
        const r = await sb.from('profiles').upsert(row);
        if (!r.error) { flash('Saved.'); await load(); return; }
        if (r.error.hint === 'birthday_locked') { flash('Your birthday is locked and can\'t be changed.'); await load(); return; }
        if (r.error.code !== '23505' && r.error.code !== '23514') { console.error(r.error); flash('That did not save. Please try again.'); return; }
        if (typed) { flash(`@${typed} is taken. Try another.`); return; }
      }
      flash('That did not save. Please try again.');
    }
    if (kind === 'circle') {
      const name = f.elements.name.value.trim();
      const r = await act(sb.rpc('create_circle', {circle_name: name}));
      if (r) { S.circle = r.data; S.circleAct = ''; flash(`${name} is ready. Tap Invite to bring people in.`); }
    }
    if (kind === 'chat') {
      const body = f.body.value.trim(), cid = f.circle.value;
      if (!body) return;
      const r = await sb.from('circle_messages').insert({circle: cid, body: body.slice(0, 500)}).select().single();
      if (r.error) { console.error(r.error); flash('That message did not send. Please try again.'); return; }
      f.body.value = ''; delete f.body.dataset.dirty; gotMsg(r.data); pushNow(); setTimeout(() => $('#chatin')?.focus(), 0);
    }
    if (kind === 'circleedit') {
      const cid = f.circle.value, c = S.circles[cid], name = f.elements.name.value.trim();
      if (!c) return;
      if (!name) { flash('Give the group a name.'); return; }
      const r = await sb.rpc('update_circle', {c: cid, new_name: name, new_photo: c.photo || null});
      if (r.error) { console.error(r.error); flash('Could not save the name. Please try again.'); return; }
      c.name = name; S.circleEdit = null; flash(`Renamed to ${name}.`); await load();
    }
    if (kind === 'find') { S.findQ = f.q.value.trim(); await findPeople(); }
    if (kind === 'join') { const before = myCircles().length; await joinCode(f.code.value.trim().toUpperCase()); if (myCircles().length > before) S.circleAct = ''; }
    if (kind === 'search') { S.zip = f.zip.value.trim(); S.q = f.q.value.trim(); await searchPlaces(); }
    if (kind === 'chip') {
      const c = S.compose, amount = Math.round(+f.amount.value), p = S.pots[c.pot];
      if (!p || !(amount >= 1 && amount <= 500)) { flash('Choose an amount from $1 to $500.'); return; }
      const r = await act(sb.from('chips').upsert({pot: c.pot, user_id: S.uid, amount, note: f.note.value.trim()}, {onConflict: 'pot,user_id'}));
      if (r) { S.compose = null; pushNow(); flash(`You added $${amount}. ${first(p.to)} gets one gift from everyone.`); if (S.payOn) setTimeout(() => openPay({kind: 'chip', id: c.pot, amount, label: `Your part for ${first(p.to)}: $${amount} at ${p.spot?.name || 'a local spot'}`}), 50); }
    }
    if (kind === 'gift' && S.compose?.group) {
      const c = S.compose, to = f.to.value; if (!to) return;
      const amount = Math.round(+f.amount.value), goal = 2000; // no goal: the database still wants a number, so use the most allowed
      if (!(amount >= 1 && amount <= 500)) { flash('Choose an amount from $1 to $500.'); return; }
      const id = uuid();
      const openTo = S.potOpenOn && f.elements.open?.value === 'invited' ? 'invited' : 'friends';
      if (!await act(sb.from('pots').insert({id, to_user: to, created_by: S.uid, spot: c.spot, goal, note: f.note.value.trim(), ...(S.potOpenOn ? {open_to: openTo} : {})}))) return;
      if (!await act(sb.from('chips').insert({pot: id, user_id: S.uid, amount}))) return;
      const n = nextB(S.profiles[to]?.birthday);
      if (n && n.days <= 30 && !S.claims[to + '_' + n.year]) await act(sb.from('claims').insert({target: to, year: n.year, by_user: S.uid}));
      S.compose = null; S.tab = 'home'; if (location.hash !== '#home') history.replaceState(null, '', '#home');
      const who = [...(c.invite || [])].filter(u => u !== to);
      let sent = 0;
      if (who.length && S.invitesOn) { const r = await sb.rpc('invite_to_pot', {p: id, people: who}); if (r.error) console.error(r.error); else sent = who.length; }
      flash(sent ? `Group gift started. Invited ${sent === 1 ? first(who[0]) : sent + ' friends'}.` : S.invitesOn ? `Group gift started. Now invite friends to add money.` : `Group gift started. Friends can add money from Home.`);
      if (sent) await load();
      else if (S.invitesOn && !S.payOn) { await load(); S.compose = {mode: 'invite', pot: id}; }
      else if (S.invitesOn && S.payOn) S.inviteNext = id;
      if (S.payOn) setTimeout(() => openPay({kind: 'chip', id, amount, label: `You add for ${first(to)}: $${amount} at ${c.spot.name}`}), 50);
    }
    else if (kind === 'gift') {
      const c = S.compose, to = f.to.value; if (!to) return;
      const id = uuid(), amount = c.kind === 'local' ? Math.round(+f.amount.value) : 0;
      if (c.spot?.product && !(amount >= c.spot.min && amount <= c.spot.max)) { flash(`${c.spot.name} gift cards are $${c.spot.min} to $${c.spot.max}.`); return; }
      const label = c.spot?.product ? `$${amount} ${c.spot.name} gift card` : c.kind === 'local' ? `$${amount} to spend at ${c.spot.name}` : c.kind === 'custom' ? f.label.value.trim() : '';
      const later = !!(c.later && S.schedOn && c.to === to && birthdayAt(to)), at = later ? birthdayAt(to) : null;
      const r = await act(sb.from('gifts').insert({id, from_user: S.uid, to_user: to, kind: c.kind, label, note: f.note.value.trim(), amount, spot: c.kind === 'local' ? c.spot : null, ...(at ? {deliver_at: at} : {}), chain: c.chain || (!c.group && waitingChain()?.[0].chain) || id}));
      if (!r) return;
      const n = nextB(S.profiles[to]?.birthday);
      if (n && (n.days <= 30 || later) && !S.claims[to + '_' + n.year]) await act(sb.from('claims').insert({target: to, year: n.year, by_user: S.uid}));
      S.compose = null; S.open = null;
      flash(later ? `Scheduled for ${first(to)}'s birthday, ${dayLabel(at)}. You're all set.` : c.chain ? `Passed on to ${first(to)}. The chain grows.` : `${label || giftLabel({kind: c.kind})} is on its way to ${first(to)}.`);
      if (!later) pushNow();
      if (S.payOn && amount > 0) setTimeout(() => openPay({kind: 'gift', id, amount, label}), 50);
    }
  } catch (err) { if (kind === 'getcard' || kind === 'testtap') flash(err.message); else throw err; }
  finally { if (btn) btn.disabled = false; render(); }
});
function route() {
  const h = location.hash.slice(1);
  if (h.startsWith('friend-')) { S.pendingFriend = h.slice(7).toLowerCase(); store('hb-friend', S.pendingFriend); if (S.loaded && S.profiles[S.uid] && !S.friendsOff) useLink(S.pendingFriend); }
  else if (h.startsWith('add-')) { S.pendingAdd = h.slice(4).toLowerCase(); store('hb-add', S.pendingAdd); S.tab = 'circle'; if (S.loaded && S.profiles[S.uid] && !S.friendsOff) addByLink(S.pendingAdd); }
  else if (h.startsWith('join-')) { S.pendingJoin = h.slice(5).toUpperCase(); store('hb-join', S.pendingJoin); if (S.loaded && S.profiles[S.uid]) joinCode(S.pendingJoin); }
  else if (h.startsWith('chat-')) { S.circle = h.slice(5); S.tab = 'circle'; S.open = null; history.replaceState(null, '', '#circle'); S.toChat = true; render(); return; }
  else if (TABS.includes(h)) { if (h !== 'shop') S.favMode = false; S.tab = h; S.open = null; }
  render(); scrollTo(0, 0);
}
addEventListener('hashchange', route);

/* ---------- start ---------- */
(async () => {
  try {
    const r = await fetch('/api/config');
    const cfg = await r.json();
    if (!r.ok) throw new Error(cfg.error || 'config');
    sb = window.supabase.createClient(cfg.url, cfg.anonKey);
    S.pp = cfg.paypal || null;
    S.sp = cfg.stripePay || null;
    S.tc = cfg.cards || null;
    S.fee = cfg.fee || null;
    S.wallet = cfg.wallet || null;
    S.photoBase = cfg.url.replace(/\/$/, '') + '/storage/v1/object/public/avatars/';
  } catch (e) {
    S.failed = 'The app is not set up yet: add SUPABASE_URL and SUPABASE_ANON_KEY in Vercel, then redeploy.'; render(); return;
  }
  let channel = null;
  const onSession = async session => {
    const uid = session?.user?.id || null;
    if (uid === S.uid) return;
    S.uid = uid; S.email = session?.user?.email || S.email; S.loaded = false;
    if (channel) { sb.removeChannel(channel); channel = null; }
    if (potCh) { sb.removeChannel(potCh); potCh = null; }
    if (uid) {
      channel = sb.channel('hb');
      for (const table of ['profiles', 'circles', 'members', 'claims', 'gifts']) channel.on('postgres_changes', {event: '*', schema: 'public', table}, soon);
      channel.subscribe();
      await load();
    } else { S.auth = 'start'; render(); }
  };
  sb.auth.onAuthStateChange((_e, session) => { setTimeout(() => onSession(session)); });
  const {data: {session}} = await sb.auth.getSession();
  await onSession(session);
  const back = new URLSearchParams(location.search);
  if (back.get('payment_intent') && S.uid) {
    history.replaceState(null, '', location.pathname + location.hash);
    try { await payApi({action: 'stripe-confirm', pi: back.get('payment_intent')}); flash('Paid. Thank you!'); await load(); }
    catch (e) { flash(back.get('redirect_status') === 'succeeded' ? 'Payment received. It may take a moment to show.' : 'The payment did not go through.'); }
  }
  route();
  setInterval(() => { if (S.uid && document.visibilityState === 'visible') load(); }, 60000);
})();
}
