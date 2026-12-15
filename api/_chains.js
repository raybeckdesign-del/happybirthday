// Keeps place search to local, independent businesses by dropping chains and big companies.
// Only corporations are hidden (Walmart, Amazon, Taco Bell, McDonald's...). A local business with a
// few shops in the area (a surf shop in Belmar and Asbury Park) stays. Google has no "chain" flag, so:
//   1. a list of national chains and big companies (below),
//   2. the corporate store-locator systems big brands use: locations.brand.com,
//      stores.brand.com, ?y_source= / yext links. Not plain /locations/ pages: small shops have those too.
// To let a business through, add its name to ALLOW. To block one, add it to CHAINS.

const norm = s => ' ' + String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/&/g, ' and ').replace(/['’`.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '') + ' ';

export const ALLOW = ['brave new world'];

export const CHAINS = `
starbucks|apple store|chase bank|regal cinemas|regal edwards|courtyard by marriott|marathon gas|pandora jewelry|jared the galleria|ashley homestore|ashley furniture|at home store|lush cosmetics|amc theatres|amc dine in|life time fitness|shell gas|saks fifth avenue|target grocery|target optical|subway restaurants|dunkin|dunkin donuts|peets coffee|caribou coffee|tim hortons|dutch bros|scooters coffee|biggby|coffee bean and tea leaf|tullys|pjs coffee|philz|blue bottle|gregorys coffee|joe and the juice|pret a manger|ziggis|7 brew|human bean|black rock coffee|bluestone lane|la colombe|kung fu tea|gong cha|sharetea|teavana|tropical smoothie|smoothie king|jamba|robeks|playa bowls|nekter|clean juice|juice press|krispy kreme|duck donuts|crumbl|nothing bundt cakes|insomnia cookies|paris baguette|tous les jours|great american cookies|cinnabon|auntie annes|wetzels pretzels|pretzelmaker|panera|au bon pain|corner bakery|le pain quotidien|einstein bros|brueggers|cold stone|baskin robbins|dairy queen|ritas|carvel|menchies|16 handles|sweetfrog|marble slab|yogurtland|pinkberry|haagen dazs|ben and jerrys|tcby|
mcdonalds|burger king|wendys|taco bell|kfc|kentucky fried chicken|popeyes|chick fil a|=subway|jersey mikes|jimmy johns|firehouse subs|potbelly|quiznos|arbys|sonic drive in|jack in the box|carls jr|hardees|whataburger|in n out|five guys|shake shack|culvers|steak n shake|white castle|checkers|rallys|del taco|chipotle|qdoba|moes southwest|baja fresh|el pollo loco|taco john|taco cabana|pizza hut|dominos|papa johns|little caesars|papa murphys|marcos pizza|sbarro|blaze pizza|mod pizza|pieology|jets pizza|hungry howies|round table pizza|cicis|mountain mikes|godfathers pizza|uno pizzeria|panda express|pf changs|pei wei|applebees|chilis|tgi fridays|olive garden|red lobster|outback steakhouse|longhorn steakhouse|texas roadhouse|ruby tuesday|red robin|buffalo wild wings|hooters|wingstop|zaxbys|raising canes|bojangles|churchs chicken|golden corral|cracker barrel|dennys|ihop|waffle house|bob evans|perkins|first watch|cheesecake factory|bjs restaurant|yard house|maggianos|carrabbas|bonefish grill|flemings|ruths chris|mortons|capital grille|del friscos|fogo de chao|benihana|bahama breeze|seasons 52|eddie vs|bar louie|dave and busters|twin peaks|millers ale house|old chicago|tilted kilt|world of beer|friendlys|boston market|noodles and company|sweetgreen|cava|mcalisters|jasons deli|schlotzskys|zoes kitchen|cosi|nathans famous|jollibee|habit burger|smashburger|freddys frozen custard|portillos|torchys tacos|bubbas 33|long john silvers|captain ds|dickeys|famous daves|sonnys bbq|smokey bones|logans roadhouse|saltgrass|hard rock cafe|rainforest cafe|margaritaville|chuys|on the border|uncle julios|rubios|pollo tropical|pollo campero|nandos|dig inn|just salad|chopt|tender greens|wawa|sheetz|qdoba|chuck e cheese|main event|topgolf|edible arrangements|1 800 flowers|ftd|proflowers|harry and david|
walmart|=target|costco|sams club|bjs wholesale|kroger|safeway|albertsons|publix|whole foods|trader joes|aldi|lidl|h e b|=heb|meijer|wegmans|shoprite|stop and shop|giant food|giant eagle|food lion|harris teeter|hannaford|winn dixie|sprouts farmers|fresh market|ralphs|vons|fred meyer|frys food|king soopers|hy vee|piggly wiggly|acme markets|weis markets|price chopper|market basket|save a lot|food 4 less|winco|grocery outlet|cvs|walgreens|rite aid|duane reade|dollar general|dollar tree|family dollar|five below|big lots|7 eleven|circle k|speedway|quiktrip|caseys|cumberland farms|royal farms|racetrac|=shell|exxon|=mobil|chevron|=bp|sunoco|valero|citgo|=marathon|texaco|phillips 66|conoco|loves travel|pilot travel|flying j|total wine|bevmo|specs wine|abc fine wine|
home depot|lowes|menards|ace hardware|true value|best buy|staples|office depot|officemax|=michaels|hobby lobby|joann|party city|bed bath and beyond|homegoods|tj maxx|marshalls|ross dress|burlington|kohls|macys|jcpenney|nordstrom|dillards|=belk|=saks|neiman marcus|bloomingdales|old navy|=gap|banana republic|h and m|zara|uniqlo|forever 21|american eagle|aerie|abercrombie|hollister|lululemon|athleta|nike|adidas|foot locker|champs sports|finish line|dsw|famous footwear|=journeys|dicks sporting goods|academy sports|bass pro|cabelas|=rei|big 5|sephora|ulta|bath and body works|victorias secret|sally beauty|=lush|body shop|kiehls|mac cosmetics|apple store|=apple|microsoft|gamestop|at and t|=att|verizon|t mobile|cricket wireless|metro by t mobile|boost mobile|petco|petsmart|pet supplies plus|tractor supply|autozone|oreilly auto|advance auto|napa auto|pep boys|jiffy lube|valvoline|firestone|midas|meineke|goodyear|discount tire|=monro|barnes and noble|books a million|half price books|=hallmark|=spencers|claires|=pandora|kay jewelers|zales|=jared|helzberg|things remembered|yankee candle|williams sonoma|pottery barn|crate and barrel|pier 1|kirklands|=at home|ikea|=ashley|rooms to go|la z boy|mattress firm|sleep number|container store|world market|cost plus world market|=lids|hot topic|=torrid|lane bryant|ann taylor|=loft|chicos|white house black market|j crew|madewell|=express|carters|oshkosh|childrens place|build a bear|lego store|disney store|amazon|whole foods|wal mart|wm supercenter|amzn|amazon mktp|billabong|quiksilver|=roxy|hurley|volcom|rip curl|=oneill|pacsun|pacific sunwear|zumiez|tillys|=vans|vans store|=converse|converse store|=levis|levis store|levis outlet|columbia sportswear|patagonia|north face|urban outfitters|anthropologie|free people|quickchek|=pret|pret a manger|ups store|fedex|
=chase|bank of america|wells fargo|citibank|td bank|pnc|us bank|capital one|truist|regions bank|keybank|santander|citizens bank|fifth third|huntington|m and t bank|planet fitness|la fitness|24 hour fitness|anytime fitness|golds gym|crunch fitness|orangetheory|equinox|=life time|snap fitness|f45|pure barre|corepower yoga|soulcycle|club pilates|massage envy|hand and stone|european wax center|great clips|supercuts|sport clips|fantastic sams|cost cutters|drybar|hair cuttery|=amc|=regal|cinemark|marcus theatres|marriott|hilton|hyatt|holiday inn|hampton inn|=courtyard|best western|comfort inn|days inn|super 8|motel 6|la quinta|sheraton|westin|doubletree|embassy suites|residence inn|fairfield inn|springhill suites|homewood suites|red roof
`.split('|').map(s => s.trim()).filter(Boolean);

// A name starting with = only matches exactly ("Target" yes, "Target Range Bakery" no).
const LIST = [...new Set(CHAINS.filter(c => !c.startsWith('=')).map(norm))];
const EXACT = new Set(CHAINS.filter(c => c.startsWith('=')).map(c => norm(c.slice(1))));
const OK = new Set(ALLOW.map(norm));
const OK_START = ALLOW.map(norm);

// True for a business on the ALLOW list (always shown).
export const allowed = name => { const n = norm(name); return OK.has(n) || OK_START.some(c => n.startsWith(c)); };

// True when the name is a known chain: "Starbucks", "Starbucks Coffee", "The Home Depot #123".
export function knownChain(name) {
  const n = norm(name);
  if (OK.has(n) || OK_START.some(c => n.startsWith(c))) return false;
  return EXACT.has(n) || LIST.some(c => n.startsWith(c));
}

// True when the website looks like one store of a big company.
export function chainSite(url) {
  let u; try { u = new URL(url); } catch { return false; }
  if (/^(locations?|stores?|restaurants?|locator)\./i.test(u.hostname) && u.hostname.split('.').length > 2) return true;
  return /[?&](y_source|yext)/i.test(u.search);
}

// Drops chains from a list of places ({name, website}); says how many were dropped.
export function localOnly(places) {
  const kept = places.filter(p => OK.has(norm(p.name)) || OK_START.some(c => norm(p.name).startsWith(c)) || !(knownChain(p.name) || chainSite(p.website)));
  return { kept, hidden: places.length - kept.length };
}
