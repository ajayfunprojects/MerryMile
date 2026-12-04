# Before going to production

Everything still open before Merrymile goes to production. Keep this list current: add items as they
come up and tick them off when done. Keys and sign-up steps are in `docs/SERVICES.md`.

Last updated: 2026-12-03

## 1. Things only the owner can do

- [ ] **Fill in the legal pages** (`/privacy`, `/terms`). Placeholders show as highlighted [brackets]:
  - company legal name and postal address
  - privacy and support email address (a real inbox that someone checks)
  - governing law (state and country) and the city whose courts handle disputes
  - minimum age for an account (draft says 18)
  - hosting region (from Laravel Cloud settings)
  - liability cap (draft says USD 100)
  - response and deletion time (draft says 30 days)
  - "Last updated" date
- [ ] **Have a lawyer review** the Privacy Policy and Terms, especially for EU users and health data. Ask also about
  the consent wording on traveler profiles, and whether the Halal and Jain diet labels (which can reveal religion) need consent too.
- [ ] **Email sending: Postmark** (on hold). Until it's set up, invites and password resets don't arrive.
  Steps: `docs/SERVICES.md` item 6.
- [ ] **Stay22 sign-up** and `STAY22_AID` in Laravel Cloud. Until then, hotel links earn nothing.
  Stay22 asks for a public home page and a privacy policy, which are now built. Steps: `docs/SERVICES.md` item 11.
- [ ] **Own domain** (needed for email from your own address). `docs/SERVICES.md` item 9.
- [ ] **AeroDataBox key** for real flight status (optional; samples otherwise). `docs/SERVICES.md` item 4.
- [ ] Optional: Google and Microsoft sign-in keys. `docs/SERVICES.md` items 7 and 8.
- [ ] Set a monthly spending limit on the Anthropic account.
- [ ] Optional, to earn from activity bookings: **sign up for Viator's partner program** (about 8%). Then I build the
  "Book" button on activities. `docs/SERVICES.md` item 11c.
- [ ] Optional, later: **sign up for Klook's affiliate program** if many trips are in Asia. `docs/SERVICES.md` item 11c.

## 2. Built, waiting for "deploy"

- Nothing waiting. (Ideas for each day, hidden gems and What travelers say went live on 2026-12-04.)

## 3. Check on the live site after deploys

- [x] "Compare and book" on an unbooked stay opens the partner site (checked live 2026-12-03: opens a
  Booking.com search with the city, dates and guest count; earns nothing until `STAY22_AID` is set).
- [ ] Remove the leftover empty test account "Consent Test" (`consent-…@example.com`, no trips) with the
  command runner in Laravel Cloud: `php artisan tinker --execute="App\Models\User::where('name','Consent Test')->where('email','like','consent-%@example.com')->get()->each(fn (\$u) => App\Support\AccountDeletion::delete(\$u));"`
- [x] Ideas for each day and hidden gems work with the real AI (checked live 2026-12-04).
- [ ] **What travelers say returns no reviews on the live site** (checked 2026-12-04, three lookups). Owner: run
  `php artisan tinker --execute="echo json_encode(App\Models\AiRun::where('task','activity_reviews')->latest('id')->first()?->output, JSON_PRETTY_PRINT);"`
  in the Laravel Cloud command runner and send the result, so the raw answer shows why.
- [ ] After `STAY22_AID` is added: check again that the four Stay22 buttons appear and open Stay22.

## 4. Recommended features, not yet requested

- [ ] **Contact email in the site footer** (once the address exists).
- [ ] **"Book" button on activities** (Viator first), after the Viator sign-up. Recommendations stay commission-blind
  (CLAUDE.md rule); the link is looked up only after an activity is chosen.

## 5. Later (Phase 2 and beyond, from `docs/SERVICES.md`)

- Live hotel and flight prices in the app (11b)
- Forward-your-tickets inbox (10)
- Visa rules data (12)
- Real map tiles (13)
- Live chat updates with Laravel Reverb (14)
