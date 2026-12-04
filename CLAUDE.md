# Merrymile: guide for Claude Code

Group trip planner. Laravel 13 + Inertia v3 + React 19 + TypeScript, PostgreSQL on Laravel Cloud.
Product spec: the "Travel Planner: Initial Dev Plan" doc. UI reference: the "Merrymile Planner" prototype.

## Commands

- `php artisan test`: run all tests (SQLite). Run them on Postgres before risky schema work.
- `npm run types`: TypeScript check. `npm run build`: production assets.
- `vendor/bin/pint`: PHP formatting.

## Rules

- Every schema change is a new migration with a working `down()`. Never edit a migration that has shipped.
- Every permission rule lives in `app/Support/TripAccess.php` or `app/Support/TravelerAccess.php`
  and has a Pest test for each role (`tests/Feature/PermissionsTest.php`, `PrivacyTest.php`).
- Data a role may not see is removed in `app/Support/TripPresenter.php`, on the server. Do not
  rely on the React side to hide anything.
- Passport numbers and medical notes use the `SensitiveEncrypted` cast. Never log them, never put
  them in exports, chat, AI prompts or session flash data. Trip Admins never see passport numbers.
- Medical views, passport reveals and role changes are written to `audit_logs`.
- A minor can only be on a trip together with at least one linked adult (`TripBuilder::minorProblem`).
- AI calls go through `app/Services/Ai` (the `AiClient` interface; `AnthropicClient` is the real one,
  tests bind `tests/Fakes/FakeAiClient`). Never call the SDK from a controller. Every call is logged in
  `ai_runs` with tokens and cost. Prompts get places, dates, interests, ages and need labels only:
  never names, emails, passport numbers or medical notes. Without `ANTHROPIC_API_KEY`, features fall
  back to labelled samples. Price lookups will go through `app/Services/Pricing` the same way.
- Recommendations are never for sale. What the AI suggests (trip plans, day ideas, hidden gems, "Suggest one") and
  the order they appear in depend only on the group (interests, ages, needs, places, dates) and on what travelers
  say. Prompts never mention booking partners, affiliate programs or commissions, and commission data is never
  stored where recommendation code can read it. Booking links (Stay22, and later activity partners) are attached
  after an activity is chosen, only if a partner sells it; an activity with no partner shows the same way without a
  button. "What travelers say" uses independent sources, not only a partner's own reviews. Guarded by
  `tests/Feature/RecommendationIntegrityTest.php`.
- Flight status goes through `app/Services/Flights` (the `FlightStatusProvider` interface: AeroDataBox,
  AirLabs, samples without a key). Send only the flight number and date; cache in `flight_lookups` and
  respect the daily cap. Tests fake HTTP with `Http::fake` (`FlightStatusTest.php`).
- Money is USD only in Phase 1, but keep the `currency` columns. Shared-expense math lives in
  `app/Support/Expenses.php` and works in whole cents so splits always add up; a minor's share is
  charged to an adult on the trip. Families (`trip_families`, adults only; children follow the adult
  they are billed to) combine balances and settle through a lead adult. Expense rules are in
  `TripAccess` and tested in `ExpensesTest.php`. Every expense has an item (title) and a category from
  `Expense::CATEGORIES` (notes optional). Spreadsheet import (`ExpenseImport`, `SpreadsheetReader`: .xlsx
  read with PHP's zip and XML, no extra package) checks every row before saving; non-admins may import
  only expenses they paid (`ExpenseImportTest.php`). "Pay with…" on Settle up (`PaymentHandles`):
  Merrymile never moves money; a recipient's payment details (Venmo, PayPal, Zelle, Cash App, Revolut,
  Wise on their traveler profile) go only to whoever owes them that payment (`PaymentHandlesTest.php`).
- Keep the prototype's look: reuse classes from `resources/css/app.css` rather than adding a CSS framework.
  Fonts: Geist for text (`--font`) and Space Grotesk for headings and big numbers (`--font-head`),
  both from Google Fonts in `resources/views/app.blade.php`.
- In-app actions use the `act()` helper (`resources/js/components/ui.tsx`), which keeps scroll and
  tab state. Server messages come back as a `toast` flash.
- Update the dev plan doc when a change affects the schema, a permission rule or an integration.
- Every key, account and outside service is listed in `docs/SERVICES.md` with its status. When a change
  needs a new one, add it there and to `.env.example` in the same change.
- Everything still open before production is in `docs/LAUNCH-CHECKLIST.md`. Add new pending items there
  and tick them off when done; when the owner asks for the pending list, read it from there.
