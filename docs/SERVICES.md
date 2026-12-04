# Merrymile: keys and outside services

The one list of every key, account and outside service Merrymile uses or will use. Keep it up to date:
when a feature needs a new key or service, add it here and to `.env.example` in the same change.

All keys go in **Laravel Cloud → your environment → Settings → Environment variables**, then **Deploy**.
Never paste keys into chat, email or the code.

Last updated: 2026-12-05.

## Status at a glance

| # | Service | Setting(s) | Status | Cost to start | Without it |
|---|---|---|---|---|---|
| 1 | Laravel app key | `APP_KEY` | **Done** | Free | Site shows an error page |
| 2 | Sensitive data key | `SENSITIVE_DATA_KEY` | **Done** | Free | Falls back to `APP_KEY` |
| 3 | Anthropic (Claude) for AI trip planning, day ideas and traveler reviews (web search) | `ANTHROPIC_API_KEY` | **Done**, tested live | Pay as you go (set a monthly limit) | Labelled sample plans |
| 4 | Flight data: AeroDataBox *(recommended)* | `AERODATABOX_API_KEY` | **To do** | Free Basic plan | Sample flight status; travelers type flight times |
| 5 | Flight data: AirLabs *(optional second choice)* | `AIRLABS_API_KEY` | Optional | Free tier (reportedly personal use only) | — |
| 6 | Email sending: Postmark, over SMTP | `MAIL_MAILER`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME` | **To do, on hold** until you sign up (no code change needed; steps below) | Free for 100 emails a month, then about $15 a month for 10,000 | Invites and password resets are only written to the log; admins copy invite links by hand |
| 7 | Google sign-in | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional | Free | No Google button |
| 8 | Microsoft sign-in | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` | Optional | Free | No Microsoft button |
| 9 | Your own domain | (Laravel Cloud domain settings), then `APP_URL` | Optional, needed for 6 and 10 | About $10–20 a year | Site stays on `….laravel.cloud` |
| 10 | Forward-your-tickets inbox | `INBOUND_EMAIL_DOMAIN` + an inbound mail service | Later (not built yet) | — | Address shown, mail not received |
| 11 | Hotel booking links: Stay22 (earns commission) | `STAY22_AID` | **To do**: sign up when ready; built and working without it | Free | Links open a plain Booking.com search that earns nothing |
| 11c | Activity booking links: Viator (8%), later Klook (Asia) | Partner ID from each program (names set when built) | **To do**: owner signs up; not built yet | Free | No "Book" button on activities |
| 11b | Live hotel and flight prices in the app | Not decided (goes through `app/Services/Pricing`) | Later (Phase 2) | — | No prices shown before leaving for the partner site |
| 12 | Visa rules data | Passport Index dataset (likely no key) | Later (not built yet) | Free dataset | Sample rules for US passports |
| 13 | Real map tiles | e.g. MapTiler key | Later (not built yet) | Free tier | Stylized route drawing |
| 14 | Live chat updates | Laravel Reverb (part of Laravel Cloud) | Later (not built yet) | Included in Laravel Cloud plans | Chat refreshes every 5 seconds |

## How to get each one

### 4. AeroDataBox (flight status, flight times, flight-number search)
1. Create a free account at [rapidapi.com](https://rapidapi.com) and open the **AeroDataBox** API.
2. Subscribe to the free **Basic** plan.
3. Copy your **X-RapidAPI-Key** from the API's page.
4. Add `AERODATABOX_API_KEY` in Laravel Cloud and deploy.
- Bought it on API.market instead? Also set `AERODATABOX_URL=https://prod.api.market/api/v1/aedbx/aerodatabox` and `AERODATABOX_KEY_HEADER=x-magicapi-key`.
- Limits in the app: 60 status checks and 40 new flight-number searches a day (`FLIGHT_STATUS_DAILY_LIMIT`, `FLIGHT_SEARCH_DAILY_LIMIT`).
- Before relying on it, check the free plan's terms allow use in an app like Merrymile.

### 5. AirLabs (optional)
1. Sign up at [airlabs.co](https://airlabs.co) and copy the API key from your account.
2. Add `AIRLABS_API_KEY`. If both flight keys are set, `FLIGHT_STATUS_PROVIDER=aerodatabox` or `airlabs` picks one.
- AirLabs cannot search flight numbers or look up a future date; days ahead it shows the usual timetable.
- Its free tier is reportedly for personal use; the plan that allows app use is reportedly about $49 a month.

### 6. Postmark over SMTP (sending email: invites, password resets)
Chosen over running our own mail server: a new server's mail mostly lands in spam, Laravel Cloud does not
host mail servers, and bounces, blocklists and security would be ours to handle. SMTP needs no extra package.
1. Create an account at [postmarkapp.com](https://postmarkapp.com) and a **Server** (e.g. "Merrymile").
2. Under **Sender Signatures**, verify your domain (best: add the DKIM and Return-Path DNS records Postmark
   shows) or, to start, a single sender address. Also add a DMARC record, e.g. `v=DMARC1; p=none;`.
3. Ask Postmark to approve the account. Until then it only delivers to addresses on your own verified domain.
4. Open the Server → **API Tokens** and copy the **Server API token**. It is both the SMTP username and password.
5. In Laravel Cloud set:
   `MAIL_MAILER=smtp`, `MAIL_HOST=smtp.postmarkapp.com`, `MAIL_PORT=587`,
   `MAIL_USERNAME=<server token>`, `MAIL_PASSWORD=<server token>`,
   `MAIL_FROM_ADDRESS=<the verified address, e.g. hello@yourdomain.com>`, `MAIL_FROM_NAME=Merrymile`. Deploy.
6. Test: invite yourself to a trip (People → Send invite) and use "Forgot password" once.
- If Postmark refuses a message, the invite is still saved and the admin is told to copy the link instead.
- Postmark's API package (`MAIL_MAILER=postmark`) would also work but needs `symfony/postmark-mailer`; not used.

### 11. Stay22 (hotel booking links that earn a commission)
Chosen over Travelpayouts, which closed its hotel search (Hotellook) in October 2025. One free Stay22 account covers
Booking.com, Expedia, Hotels.com, Vrbo, Agoda and Trip.com, sends each visitor to their local site, and "roam" picks
the site most likely to convert. Fits US, EU and South American trips.
1. Sign up free at [hub.stay22.com](https://hub.stay22.com/en/auth/signup) with the public website (Stay22 and the
   booking sites expect one).
2. Copy your **affiliate ID (AID)** and set `STAY22_AID` in Laravel Cloud. Deploy.
3. Check: open a stay that is not booked → Compare and book → the buttons now read "See hotels and prices",
   Booking.com, Expedia and Vrbo. Earnings show in the Stay22 dashboard under campaign `merrymile`, split by
   `stay_card`, `home` and `overview`.
- What leaves Merrymile: place (city, map point), dates, number of adults and children, children's ages. Nothing else.
- Clicks are counted in `booking_clicks` (trip, stay, site, where in the app; no user).
- The commission note ("Merrymile may earn a commission…") is required in the US and EU; keep it.

### 11c. Activity booking links (not built yet)
Earn a commission when someone books a tour or ticket from an activity, like Stay22 does for hotels.
1. **Viator** (owned by Tripadvisor): join the partner program at
   [partnerresources.viator.com](https://partnerresources.viator.com/travel-commerce/affiliate/). About 8% of
   bookings made within 30 days of a click, paid after the activity takes place; theme parks are excluded. The free
   account includes basic API access (product search, ratings), which is what lets us find the matching product.
2. **Klook** (optional, strongest in Asia, about 2 to 5%): join its affiliate program once trips to Asia are common.
3. Send the partner IDs here (never in chat); they go in Laravel Cloud, then the "Book" button gets built.
- Rule (CLAUDE.md): the AI chooses activities without knowing about partners; the booking link is looked up after.
  Commission never changes which activities appear or their order.
- Show the commission note next to activity booking buttons, as for hotels.

### 7. Google sign-in (optional)
1. In [Google Cloud Console](https://console.cloud.google.com) → **APIs & Services → Credentials**, create an **OAuth client ID** (Web application).
2. Authorised redirect URI: `https://YOUR-DOMAIN/auth/google/callback`.
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The button appears by itself.

### 8. Microsoft sign-in (optional)
1. In the [Azure portal](https://portal.azure.com) → **App registrations → New registration**.
2. Redirect URI (Web): `https://YOUR-DOMAIN/auth/microsoft/callback`.
3. Create a client secret; set `MICROSOFT_CLIENT_ID` and `MICROSOFT_CLIENT_SECRET`.

### 9. Your own domain (optional)
Buy a domain, add it in Laravel Cloud's domain settings, and set `APP_URL=https://yourdomain.com`.
Needed for sending email from your own address and for the ticket inbox.

## Payment apps for settling up (no signup needed)

Settle up shows "Pay with…" buttons using each person's own Venmo, PayPal, Zelle, Cash App, Revolut or
Wise details (added on their traveler profile). Merrymile has no account with these services and never
moves money. Links: Venmo `venmo.com/<user>?txn=pay&amount=&note=` (community-documented, test on a phone),
PayPal `paypal.me/<name>/<amount>USD` (documented), Cash App `cash.app/$<tag>` and Revolut
`revolut.me/<tag>` (amount typed by the payer); Zelle and Wise have no link, so the details are copied.
A real money-movement integration (Zelle through a bank-linking provider such as Teller, or Stripe
Connect) was considered and not chosen: bank linking, compliance and fees.

## Looked at and not used

- **PlaneTrack (planetrack.ai)**, evaluated 2026-12-03: an aircraft-position tracker (ADS-B). Its API looks
  aircraft up by transponder code (ICAO24), not airline flight number, and shows no schedules, delays,
  gates or cancellations; the free API tier is 100 calls a day with data 15 minutes old. Not suitable for
  airline status; AeroDataBox stays. Could later show a live plane on a map.

## Done

- **1 `APP_KEY`:** set in Laravel Cloud. Never change it (everyone would be signed out).
- **2 `SENSITIVE_DATA_KEY`:** set. Never change it (encrypted passport and medical data could no longer be read).
- **3 `ANTHROPIC_API_KEY`:** set and verified with a real plan. Keep a monthly spending limit in the Anthropic console.
  - "What travelers say" uses Claude's **web search tool** (same key, no extra sign-up). It must be allowed for the
    organization in the Anthropic console (Settings, Privacy/Features: web search). Each lookup uses up to 3 searches
    (USD 10 per 1,000 searches) plus tokens, roughly USD 0.05 to 0.20, and is reused for 30 days by every trip.
    Optional limits: `AI_IDEAS_DAILY_LIMIT` (30), `AI_REVIEWS_DAILY_LIMIT` (20), `AI_REVIEW_SEARCHES` (3).
  - "Ideas for each day" is one ordinary call per up to 10 days, roughly USD 0.02 to 0.06.
