# Wevalla

Local gifting for the people you love, any day, for any reason. People form circles with family, friends or coworkers, send a small gift from a local shop, see whose birthday is coming up, claim it ("I've got this one"), send a small gift with a note, and pass a gift they receive on to the next person, building friend chains.

Local businesses are found by zip code through Google Places. The sender chooses a business and an amount ("$20 to spend at Blue Door Cafe"). Businesses never have to sign up. In this early version gifts are promises with a note: no money moves yet.

## How it's built

| Part | What it is |
| --- | --- |
| `index.html`, `app.js`, `logo.png` | The app: one page that works on any phone browser |
| `vendor/supabase.js` | Supabase's browser library (supabase-js 2.119.2, MIT license), stored here so the app doesn't depend on a CDN |
| `api/config.js` | Gives the page the two public Supabase values |
| `api/places.js` | Searches Google Places by zip code; the Google key stays on the server and only signed-in users can search |
| `supabase/schema.sql` | Database tables and the rules that keep each circle private (includes everything below) |
| `supabase/fix-permissions.sql`, `supabase/group-gifts.sql`, `supabase/friends.sql` | Updates for a database set up with an earlier `schema.sql`: run each once |

Hosting: Vercel (the page and the two `api/` functions). Database and sign-in: Supabase.

## Setup (one time)

### 1. Supabase: create the database
1. In your Supabase project, open **SQL Editor** → **New query**.
2. Paste the whole of `supabase/schema.sql` and click **Run**. It should say "Success. No rows returned."
   (Already set up with an older version? Run `supabase/group-gifts.sql`, `supabase/friends.sql`, `supabase/circle-delete.sql`, `supabase/area.sql`, `supabase/payments.sql`, `supabase/friend-links.sql`, `supabase/server-access.sql`, `supabase/photos.sql`, `supabase/gift-cards.sql` and `supabase/notifications.sql` the same way.)

### 2. Vercel: put the app online
1. In Vercel, click **Add New…** → **Project** and import the `happybirthday` repository from GitHub.
2. Before deploying, open **Environment Variables** and add these three:

| Name | Where to find the value |
| --- | --- |
| `SUPABASE_URL` | Supabase → Project Settings → Data API (or API) → Project URL |
| `SUPABASE_ANON_KEY` | Supabase → Project Settings → API Keys → the **anon / public** key (or "publishable" key) |
| `GOOGLE_PLACES_API_KEY` | The Google Cloud key you created for Places API (New) |

   Never use Supabase's **service_role / secret** key here.
3. Click **Deploy**. Vercel gives you a web address like `happybirthday-xxxx.vercel.app`.

### 3. Supabase: allow sign-in links to your address
1. Supabase → **Authentication** → **URL Configuration**.
2. Set **Site URL** to your Vercel address (for example `https://happybirthday-xxxx.vercel.app`).
3. Under **Redirect URLs**, add the same address followed by `/**`.

Open the Vercel address on your phone, sign in with your email, and start a circle.

## Good to know
- Supabase's built-in email sender only sends a few sign-in emails per hour. That's fine for testing with friends; before a wider launch, connect your own email service under Authentication → Emails → SMTP settings.
- Google charges per business search after a free monthly amount. Set a budget alert in Google Cloud Billing.
- Results from Google are shown live and not stored, except the business name, address and Google place ID saved with a gift.

## Next steps
- Real money: Stripe for payments and prepaid virtual cards (Stripe Issuing) for "money to spend there".
- Phone apps for iPhone and Android.
- Group gifts and chain sponsorships.

## Payments with Venmo and PayPal (sandbox first)

Paying for money gifts and group gift shares runs through PayPal Checkout, which shows a Venmo button to people in the US. It stays hidden until all of these Vercel environment variables are set:

| Name | Value |
|---|---|
| `PAYPAL_CLIENT_ID` | From developer.paypal.com → Apps & Credentials (Sandbox while testing) |
| `PAYPAL_CLIENT_SECRET` | Same page. Server only. |
| `PAYPAL_ENV` | `sandbox` while testing, `live` for real money |
| `SUPABASE_SERVICE_KEY` | Supabase → Project Settings → API Keys → secret key. Server only: lets `api/pay.js` mark things paid. |

Also run `supabase/payments.sql` once. The amount charged always comes from the database, and only the server can mark a gift or chip-in paid.

### Real brand gift cards (Tremendous)

Gift cards show up on the **Send a gift** screen once payments work and these are set:

| Name | Value |
|---|---|
| `TREMENDOUS_API_KEY` | tremendous.com → Team settings → Developers → API key. Use a **sandbox** key while testing. Server only. |
| `TREMENDOUS_ENV` | Leave unset (sandbox, pretend cards). Set to `live` only once Tremendous has approved the app and the account has money in it. |

Also run `supabase/gift-cards.sql` once. After a brand gift is paid, `api/pay.js` buys the card from Tremendous (paid from the Tremendous balance) and saves its redeem link. Only the person who received the gift can read that link. Ordering is safe to repeat: the same gift never buys two cards.

### Notifications and scheduled gifts

Run `supabase/notifications.sql` once. Then:

- When someone gets a gift, everyone in their circles gets "Sam just gifted Dave" in the app (the bell on Home) and, if they turned it on, on their phone. The person who got the gift is told too.
- When sending, choose **When → On their birthday**. It's paid now and appears the morning of their birthday. Until then only the sender sees it (and can cancel it if it isn't paid).
- Phone notifications use Web Push. On iPhone they work once the app is added to the Home Screen (Share → Add to Home Screen). The signing keys are made from `SUPABASE_SERVICE_KEY`, so there's nothing else to set up.
- `vercel.json` runs `/api/push` every morning (13:00 UTC) to deliver scheduled gifts. Optional: set `CRON_SECRET` in Vercel so only Vercel can run it.

## Service fee

Every payment adds a service fee on top of the gift; the person receiving it still gets the full gift.
Run `supabase/fees.sql` once in Supabase. Set the fee in Vercel → Settings → Environment Variables, then redeploy:

- `FEE_PERCENT`: percent of the gift (default 5)
- `FEE_FLAT`: dollars added to every payment (default 0.99)
- `FEE_MIN`: the smallest fee in dollars (default 0)

Fee = the bigger of `FEE_MIN` and `FEE_FLAT + FEE_PERCENT% of the gift`. Set `FEE_PERCENT` and `FEE_FLAT` to 0 to turn it off.
Each payment's fee is saved in `payments.fee_cents`; `supabase/fees.sql` has a query that totals them by month.

## Local businesses only

Place search drops corporations and national chains (`api/_chains.js`): a list of national brands, plus the
corporate store-locator systems big brands use (locations.brand.com, stores.brand.com, Yext links). A local business
with a few shops in the area (a surf shop in Belmar and Asbury Park) is kept.
Any business with **more than 5 locations** is hidden too (`api/_branches.js`): its name is searched nationwide and
the results sharing its website are counted. Each website is checked once and saved for 180 days in `chain_counts`
(run `supabase/branches.sql`), at most 20 new checks per search, so the extra Google cost stays small. To let a business through, add its name to `ALLOW` in that file; to block one, add it to `CHAINS`.
Searches ask Google for each place's website, which Google bills at a higher tier than before.

## Group gifts: add money, no goal

Group gifts have no goal. Friends add what they like; the card shows the running total and who added what.
When someone adds money, the person who started it and everyone who already added get a notification
("Ray added $20 to Jacqui's group gift"). Run `supabase/group-adds.sql` once in Supabase for those notifications.

## Birthdays + local, together

Run `supabase/celebrate.sql` once in the Supabase SQL editor (it is also in `schema.sql`).

- **Local favorites**: everyone can pick up to 5 local spots they love (Profile, or the Home nudge). Friends see them on the birthday card and when they celebrate that person, with a one-tap "Treat them".
- **Next birthday card** on Home: countdown, their favorites, any group gift for them, and "Celebrate" / "I'll treat them".
- **Birthday celebration**: on your birthday the app opens a celebration screen once (confetti, who celebrated you, at which local shops). It stays on Home for 3 days, and lives at `#party`.
- **Community pulse**: `community_pulse()` (monthly totals per town) is in the database but no longer shown on Home.

## The Wevalla card (gift money that only works at the shop)

Every paid gift for a local shop becomes a **balance** for that shop (`balances` table). My gifts shows
"$X left of $Y" per shop. When the person pays at the counter with their Wevalla card, Stripe asks
`/api/issuing` in real time, and the payment is approved only if:

- it is in person (not online), not cash, an ATM, a money transfer or gambling;
- the shop is not a chain, and it matches a shop they have a gift for (name + ZIP; the shop's card-network
  id is learned the first time and used after that);
- the gift is open (scheduled gifts open on the day) and there is enough left. If the bill is more,
  the card is declined and they pay the rest another way.

Tips, refunds and canceled payments adjust the balance automatically.

**Turn it on**
1. Run `supabase/wallet.sql` in the Supabase SQL editor. My gifts now shows balances and a
   "Try a test purchase" box (pretend purchases, nothing real moves; "Undo test purchases" puts the money back).
2. Later, for real cards: in Stripe, apply for **Issuing** (test mode works right away). In Vercel add
   `STRIPE_SECRET_KEY` (starts with `sk_test_`). In Stripe → Developers → Webhooks, add the endpoint
   `https://YOUR-SITE/api/issuing` with events `issuing_authorization.request`,
   `issuing_authorization.updated` and `issuing_transaction.created`, then copy its signing secret into
   Vercel as `STRIPE_ISSUING_WEBHOOK_SECRET`. Redeploy. My gifts then shows "Get your Wevalla card".
3. Adding the card to Apple Pay / Google Pay with one tap needs a phone app (Stripe "push provisioning");
   until then the card number can be added to the wallet by hand.

### Every gift is its own card

Run `supabase/gift-cards-each.sql` once (after `wallet.sql`). Then each gift in My gifts has its own
virtual card that only works at that gift's shop and only up to what's left on it:

- The first time someone uses a gift, they enter their legal name, address and mobile number once
  (Stripe makes them a cardholder). Every gift after that turns on with one tap.
- A gift's screen can show its card number (drawn by Stripe in secure frames, so the app never sees it),
  to add it to Apple Wallet or Google Wallet by hand. One-tap "Add to Apple Wallet" needs a native iPhone app.
- Each tap on a gift's card can only use that gift. Wrong shop, used up, cash or chains: declined.
- Cards made before this (one per person) keep working and use any matching gift.

## Invite friends to a group gift
Every open group gift has an **Invite friends** button. Pick (or search) your friends and people in your
circles; they get a notification and can add money, even if they don't know the birthday person. The
birthday person never sees it until it's sent. Run `supabase/pot-invites.sql` once to turn it on.

### Open to everyone, or invite only

Run `supabase/pot-open.sql` once (after `pot-invites.sql`). When someone starts a group gift they choose:
**Open to everyone** (all of the birthday person's friends, plus anyone invited) or **Invite only**
(only the people they invite, plus anyone who already added money). The person who started it can
switch it while it's open. Either way, a group gift is one gift and one card for the birthday person,
however many people add money.

## Invite friends to a circle

Run `supabase/circle-invites.sql` once. In a circle, **Invite friends** lists your Wevalla friends; the ones
you pick get a notification and a card on Home with **Join** or **No thanks** (joining shares their
birthday with the circle, so they say yes first). The invite code is still there for people not on Wevalla.

## Circle chat, group photo and name
Run `supabase/circle-chat.sql` once. Each circle gets a group chat (only people in the circle can read
or post; you can delete your own messages) and, like a group text, a photo and name that anyone in the
circle can change: tap the circle's picture. New messages show up live, with a red count on the circle.

Run `supabase/chat-notes.sql` once to get phone notifications for chat ("💬 Jess in Beach Crew: …").
Each person gets at most one every 5 minutes per circle, and none while they're chatting there
themselves. **Mute** in a circle's chat turns them off just for you.

## Birthdays are locked
A birthday can be fixed for 24 hours after it's first saved, then it's locked, so nobody can move it
around to get more gifts. Run `supabase/birthday-lock.sql` once. To fix one for someone, change it in the
Supabase Table Editor (the server is still allowed to).

## Apple Pay, Google Pay and card (Stripe)
The pay screen shows Apple Pay / Google Pay and "Pay with card" (Stripe), next to Venmo and PayPal.
Money lands in your Stripe balance, the same account that pays shops for the Wevalla card.
In Vercel add `STRIPE_SECRET_KEY` (sk_test_...) and `STRIPE_PUBLISHABLE_KEY` (pk_test_...), then redeploy.
For Apple Pay, add your domain in Stripe: Settings -> Payment methods -> Payment method domains.
Add `payment_intent.succeeded` to the Stripe webhook at `/api/issuing` so a payment still counts if
someone closes the app right after paying. Test card: 4242 4242 4242 4242, any future date, any CVC.
