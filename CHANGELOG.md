# Changelog

All notable changes to TripSathi. Versions follow the roadmap in `docs/ENHANCEMENT_ROADMAP.md`.

## Unreleased — Festival data model (2026-12-20)

- **Fix: client build on Linux (found on the first Render deploy).** Windows ignores upper and lower case in file names, Linux does not. Git held `DashboardSideBar.jsx` and `UseLocalStorage.js`, while three files imported `DashboardSidebar` and `useLocalStorage`, so `vite build` failed on Render with "Could not resolve". The three imports now use the file names exactly as Git has them (`DashboardLayout.jsx`, `useTripForm.js`, `PlanTrip.jsx`). A script that checks every relative import against the Git file list now finds 0 mismatches.
- **Deployment guide.** New `docs/DEPLOY_RENDER.md`: step-by-step staging deploy on Render (server as a free Web Service, client as a Static Site with `/api/*` and SPA rewrites, Atlas, seeds, checks). Written from the code and Render's documentation; not tried on a real account.
- **Documentation brought up to date.** `API_REFERENCE.md` (public `/festivals`, admin festival routes, `otherIssues` on sensitivity, `errors` on AI usage), `DATABASE.md` (festivals collection, provenance fields) and `ADMIN_GUIDE.md` (festivals, "Why calls failed", change-history search). The endpoint count line in `API_REFERENCE.md` was not recounted.
- **Photo: Changu Narayan.** Added to `server/data/seed/national/media.json` with the credit "Bishalbaral9, CC BY-SA 4.0, via Wikimedia Commons". The author and licence come from a search-result snippet, not from the Commons file page (not reachable from the workspace), so please open the `sourceUrl` once and check them. Apply with `npm run seed:catalog -- --update`.
- **Data provenance fields (audit D-02, item 6).** Every record that has data-quality fields (destinations, attractions, activities, park fees, risk profiles, route legs) can now carry optional `sourceType` (official, provider-confirmed, market-estimate, dynamic), `confidence`, `validFrom`, `validUntil`, `reviewedBy` and `reviewedAt` (`models/shared.js`, `constants.js`). Rules: a record called official or provider-confirmed needs a real source name and a check date; valid-until cannot be before valid-from; a review date cannot be in the future. The admin API accepts the new fields (`validators/admin.js`). The destination page shows the kind of source, confidence, check date and a note when the valid-until date has passed, only when a record has them (`DestinationDetails.jsx`, `catalogApi.js`, Nepali lines). Nothing existing changes: all fields are empty, no migration, no index, and costs and the planner are untouched. 6 new server model tests. **Not done:** admin form inputs for the new fields (the API takes them), cost ranges (D-03, needs real figures), per-category status chips on the budget table.
- **Open items 4 and 5 (festivals).** (4) The note beside a festival date that an admin has not approved yet now reads "Date not confirmed yet" instead of "Awaiting admin check", which meant nothing to a traveller (`FestivalCalendar.jsx`, Nepali line updated). The source and check date are still shown. (5) Losar was described as one festival in "February or early March", but the three Lhosars are separate New Years: Tamu (Gurung), Sonam (Tamang) and Gyalpo (Sherpa). The description, usual timing ("Late December to March, depending on the community") and months (12, 1, 2, 3) now say so, in both `data/festivals.js` and `server/data/seed/festivals.json`. The three dated occurrences were already separate. Names and communities checked against Wikipedia and Nepali news pages; the dates themselves are still the unapproved ones from the Gazette notice. **To apply the Losar text to the database, run the festival seed again** (`npm run seed:festivals`, or the command your `package.json` lists for festivals).
- **Open dashboard items 1, 2, 3 and 9.** (1) The trip page's "On this page" row scrolls sideways; its right edge now fades so it is clear there are more links (`results.css`). (2) A notification row has two small icon buttons (mark as read, delete) with tooltips plus one "View" button, instead of three text buttons (`NotificationItem.jsx`). (3) On the Create trip destination cards the weather line and the "About N days" line both had `margin-top: auto` and shared the free space, so they sat at different heights from card to card; now they stack at the bottom (`wizard.css`). (9) An API error with no message of ours in it and a 5xx status now reads "The server is not answering right now. Please try again in a moment." instead of "Something went wrong" (`services/api.js`, with 3 tests in `apiErrors.test.js` and a Nepali line). Server: the public festivals route is now in the route inventory used by the security tests.
- **Budget table explains the rating (step 5 of the dashboard review).** "If the budget changes" showed "Less suitable" on every row without saying why: that rating comes from rules that ignore the budget (travel time, pace, interests, season, altitude). The server now also returns `otherIssues` (the broken rules other than the budget one, from the real score; `whatIfExtras.js`), and the table shows them above it when no affordable row reaches "Works well". Calculations are unchanged. One new server test and one Nepali line.
- **Dashboard overview order (step 4 of the dashboard review).** The overview now shows the next trip, get-ready checklist, the four numbers, then the trip lists with suggestions and favourites; "Season now", the festival calendar, the journey map and badges moved below them (`Dashboard.jsx`; `.dashboard-grid` gets a bottom margin in `dashboard.css`). Nothing was removed. Page width was checked: every dashboard page already uses the same 1280px content width; only the Create trip form is narrower (900px) on purpose, so it was left as is.
- **Profile "Delete account" card and Ask button room (step 3 of the dashboard review).** "Delete account" is now its own card with a red border and title, instead of a heading under a divider inside "Your data" (`AccountData.jsx`, `.card--danger` in `dashboard.css`). Dashboard pages have 5rem of bottom padding (was 3rem) so the floating Ask button no longer covers the last content. The delete flow (password, confirm dialog) is unchanged.
- **CSS cleanup (step 2 of the dashboard review).** 13 rules were defined twice: in `polish.css` and in `components.css` or `dashboard.css` (`.card`, `.form-label`, `.form-control`, `.form-control:focus`, `.page-header__title`, `.dashboard__main`, `.dashboard-sidebar`, `.dashboard-topbar`, `.sidebar-nav__link.is-active`, `.stat-card`, `.stat-card__icon`, `.stat-card__value`, `a.stat-card:hover`). Each is now defined once, in `components.css` or `dashboard.css`, with the values that actually applied; dead rules in `polish.css` are dropped. Checked by comparing browser-computed styles of 21 elements before and after, in light and dark at 1280, 700 and 400 px: identical except for one fix. **Fix:** an input with `form-control--error` now shows its red border; `polish.css` had been overriding it with the normal border colour. 29 duplicated selectors in the public pages and admin are not touched yet.
- **Dashboard readability (step 1 of the dashboard review).** Dark-mode text selection is readable again (dark teal on a light teal highlight; it was navy on dark teal, contrast 1.7:1, now 11.5:1). Small dashboard text (trip rows, notifications, suggestions, journey tiles, badge tiles) is 13px via a new `--font-size-caption` token instead of 11 to 12px; the sidebar count badge keeps 12px. Locked travel badges no longer use `opacity: 0.7`, which pushed their text below the AA contrast limit; the dashed border still marks them as not earned. Files: `styles/variables.css`, `styles/dashboard.css`, `styles/dark.css`.
- **Register form wording and behaviour.** The "e.g. Sita Sharma" placeholder is now "Your full name"; the email and phone placeholders read "Email address" and "10-digit mobile number" (Login and Forgot password too), all with Nepali text. An empty field is no longer flagged just for tabbing past it (it is still reported on submit); form fields sit slightly closer (`gap` 5 to 4). Files: `pages/Register.jsx`, `Login.jsx`, `ForgotPassword.jsx`, `i18n/ne.js`, `styles/auth.css`.
- **Login and Register layout.** The brand panel text now sits in a centred block (max 28rem) instead of at the far left; the form is a proper card (surface, border, radius, shadow) on tablets and desktops and stays frameless on phones; browser autofill no longer turns the email field grey-blue (light and dark); links on the form have a visible keyboard focus ring. File: `styles/auth.css`.
- **Route legs toolbar.** "Add route leg" now sits top right at small size, like the Festivals tab, instead of on the left. File: `components/admin/RouteLegsTable.jsx`.
- **Admin row actions.** View, Edit and Delete icons now have hover tooltips (only Hide/Show had one). Delete is set a little apart and turns red on hover or focus. Route legs use the same icon buttons instead of a red "Delete" button on every row. Delete confirmations are unchanged. Files: `pages/admin/ManageDestinations.jsx`, `ManageAttractions.jsx`, `ManageActivities.jsx`, `components/admin/RouteLegsTable.jsx`, `styles/components.css`.
- **Admin wording and change history.** AI usage says "token prices have not been set up" instead of naming `server/.env`; System status says "Running for … (live site / test setup)" instead of "Server running … (development)". Change history gained "Search by name" (Enter or Search; the server already supported it), a Clear button, and the CSV export follows the search. Files: `pages/admin/AiUsage.jsx`, `components/admin/SystemStatusCard.jsx`, `components/admin/AuditLogTable.jsx`, `styles/admin.css`.
- **Admin polish.** The full-screen "Loading TripSathi…" cover now follows the theme (it was a fixed light grey in dark mode). In admin data tables: name columns have a 14rem minimum width on tablets and desktops so rows are not tall and narrow; filters share each row equally (no lonely last filter) and the Export/Clear buttons keep their size; column headings are 13px in normal case instead of 12px capitals, and the grey second line under names is 13px. Files: `styles/components.css`, `styles/admin.css`.

- **AI usage: "Why calls failed".** The failure code was already stored with every failed call but never shown. The AI usage page now lists failures by feature with a plain-words meaning and what to check (key rejected, busy or limit reached, timeout, unreachable, not configured), the code, and the Nepal date of the last one. The server summary gained an `errors` list (code and counts only; no question or answer text). New `utils/aiErrors.js` with 2 tests.

- **Admin overview, "Needs attention":** now also lists attractions with an unknown entry fee, festival dates waiting for your check, park fees awaiting verification, travel legs that are only sample estimates, and risk profiles (a clear "none loaded" line when the table is empty, otherwise the drafts waiting for review). Each line links to the right place: Attractions with the fee filter set, or the matching Data sources tab (`?tab=`). The server's overview `health` object gained six counts (`attractionsFeeUnknown`, `routeLegsEstimated`, `parkFeesUnverified`, `riskProfilesTotal`, `riskProfilesUnverified`, `festivalDatesPending`); existing keys are unchanged.

- **Admin tables of numbers:** the column headings in Data quality, AI usage and the system counts card now line up with their figures (they were left-aligned over right-aligned numbers, so "Verified" appeared above the Total). New `cost-table--numeric` style in `results.css`; figures use tabular digits.

- **Navigation bar:** on the home page the section being read ("How it works", "Features") is highlighted and "Home" steps aside (new `hooks/useActiveSection.js`). Hover and active link text uses `--color-primary-text`, so it is readable in dark mode.
- **"Ask" button** no longer covers the footer line (the footer bottom row keeps clear of it) and sits a little further from the scrollbar.
- **Province tiles:** the seven tiles wrap and centre (4 + 3) instead of leaving an empty slot; 2 per row on tablets, 1 on phones.

- **Festivals are now data with sources.** New `Festival` collection with dated occurrences (year, exact days as date-only text, status official / calculated / approximate / unconfirmed, source name and link, "checked on" date, review state). Rules are enforced by `utils/festivalRules.js` and the model. Public `GET /api/festivals`; admin `GET/POST/PATCH /api/admin/festivals` with change history. No delete: festivals are hidden, never removed.
- **Calendar shows the exact days, status, source and check date** where a dated entry exists, and "Approximate dates" with the usual months where it does not. A year with dated entries no longer lists the festival in months where it does not fall. The built-in list remains as a fallback if the server cannot be reached.
- **Admin:** Data sources, new "Festivals" tab: edit festivals, add dated entries, and tick "I checked this date against the source myself" to approve. The change history has a "Festivals" filter.
- **Data:** `npm run seed:festivals` (safe to repeat, never changes what exists, `--dry-run` supported) loads 15 festivals and 14 dated entries from the Ministry of Home Affairs 2083 BS public holiday list. The Gazette PDF itself could not be opened, so every entry is **pending** until an administrator checks it. Details in `docs/CALENDAR_RELIABILITY_AUDIT.md`, section 2c.
- **Tests:** server `festivalRules.test.js` and `models.festival.test.js` (24 tests, include the seed file); client `festivalCalendar.test.js` (9 tests). Client total 53/53. No server integration test for the new routes yet.

## Unreleased — Home page fixes (from the owner's screen recording, 2026-12-19)

- **Dark-mode text that could not be read:** new token `--color-primary-text` (same colour as before in light mode, light teal in dark mode) replaces the dark teal that was used as text on soft surfaces: filter chips, tag badges, example chips, avatar badges and a few smaller labels. The hero badge and the footer logo word use fixed light colours because they sit on always-dark backgrounds. `.btn--light` (the "Plan a trip" button on the teal band and the next-trip card) now has fixed colours; it was dark on dark in dark mode.
- **Signed-in visitors:** the call-to-action band and the footer no longer offer "Create an account" or "Log in"; they link to planning a trip, saved trips, the dashboard and the profile.
- **Star ratings removed from the home page destination cards.** They were catalog numbers, not traveller reviews. The explore cards still show them (not changed, see `docs/UI_UX_AUDIT.md`).
- **Home map:** hovering a province always showed "0 destinations" because the map counted by "Karnali Province" while the map shapes are named "Karnali". Fixed. Clicking a province on the map sent `?province=Karnali`, which the server refuses (it needs "Karnali Province"); fixed. The legend and panel now say "on the map", because only places with coordinates are drawn.
- **"Best places this month" row:** it now stops while you point at it or tab into it, and its edges fade instead of cutting cards in half.
- **Festival calendar redesigned (layout only, no new dates):** each festival is a full-width row (name and date, description, status, link) instead of one small card in an empty panel; every month button shows its year and a dot when festivals are listed; every entry carries an "Approximate dates" badge; the lunar-calendar warning is a visible note; the empty-month message is now translated and names the month and year. Still months only: real dates, sources and statuses need the data model in `docs/CALENDAR_RELIABILITY_AUDIT.md` (C-05).
- **Explore cards:** the star-rating badge is gone there too (catalog numbers, not reviews). Sorting by "popular" is unchanged.
- **Calendar time zone (audit items C-01 and C-02):** the browser now uses the **Nepal date** for "today" (`todayISO()` in `utils/formatDate.js`, `Asia/Kathmandu`), as the server does. Before, it used the visitor's own time zone, so near midnight a visitor outside Nepal could pick a departure the server called "in the past", and the date pickers' minimum, trip status and "days left" could differ from the server by a day. Adding days and counting days between dates now use UTC arithmetic on the date alone, like the server, so a daylight-saving change in the visitor's zone cannot move a date. The wizard's "date in the past" check uses the same Nepal date.
- Tests: 20 new client tests (`client/tests/formatDate.test.js`): the Nepal midnight boundary to the second, month, year and leap-day ends, impossible dates, and the same results with the browser set to six time zones including daylight-saving weeks. Client total 44 of 44.
- Five new Nepali sentences in total, one old one removed. No server, database or API changes.

## v0.22.0 — Module 11: Sustainability (unreleased until you tag it)

- **Travel impact on every trip:** `GET /api/trips/:id/sustainability` repeats the existing indicative travel-emission estimate for each way of getting around (tourist bus, private car or jeep, domestic flight) and works out, on the server, which switch would save how much. The trip page shows it with a table, tips and a short "Travel lightly" list. Viewers and editors can read it.
- **Honest limits:** travel between places only, UK Government factors as a stand-in, no local taxis, stays or food, no score, no offsets. It is not a carbon footprint.
- Tests: tip rules (offline) and the endpoint in the role-matrix database test (syntax-checked only).

## v0.21.0 — Module 10: Local experiences (unreleased until you tag it)

- **Tag:** activities have an optional `localExperience` flag (admin API accepts it; `GET /api/activities?local=true` filters). I tagged 10 of the 40 seed activities that are about local food, villages, culture or markets (Newari food trail, Tharu cultural show, Village nature walk, Bandipur Bazaar walk, Kagbeni village exploration, Muktinath to Jharkot village walk, Tea garden walk, Local tea and food tasting, Gurung Museum visit, Stone-paved village trail walk). **This is my editorial choice, not reviewed by anyone local.**
- **Destination pages** show a "Local experiences" section (only where something is tagged) and a short fixed "Good manners" list.
- Run `npm run seed:catalog -- --update` to store the tags.
- Not built: community-run homestay listings, booking, festival data moved to the server, admin form field for the tag (the API accepts it).

## v0.20.0 — Module 9: Group collaboration (unreleased until you tag it)

- **People on a trip:** the owner invites an email address as Viewer or Editor (up to 8 people, 20 waiting invitations, 30 days). The answer is the same whether or not the address has an account. Invitations show in Dashboard > Shared trips once the person has a confirmed email address; they accept or decline. Owners can change roles, remove people or cancel invitations; members can leave.
- **What each role can do:** viewers read the trip, budget, readiness, checklist and spending; editors also change days, notes, checklist, spending and readiness confirmations. Everything else stays owner-only and members get the same 404 as strangers. Version history records who made each change.
- **Comments:** short comments (500 characters, 200 per trip) from any member; delete your own, the owner can delete any.
- **Privacy:** members see names, never email addresses; invitations, memberships and comments are removed with an account or a trip; the data export lists your comments.
- Notifications for invitations and "joined your trip" (English and Nepali). No emails are sent.
- New tests: offline (validation, models, Nepali texts) and one database file with the full role matrix (checked for syntax only). Not verified: that file, browser checks (G13), Nepali layouts.
- Out of scope: live co-editing (changes appear on reload), emailed invitations, splitting expenses, voting, chat.

## v0.19.0 — Module 8: Personalization (unreleased until you tag it)

- **Saved choices used:** the profile now saves where you stay, how you get around and how active you like to be, besides interests, budget level and pace. A new trip form starts from them (a restored draft, a ready-made trip or anything you typed is never changed).
- **Server suggestions:** `GET /api/users/recommendations` ranks destinations with fixed rules: 3 points for each saved interest, 2 for each interest of earlier trips, 1 for a daily cost at or under the middle for your budget level, 1 or minus 3 for altitude against your activity level (easy up to 2,500 m, moderate up to 3,500 m), 1 for a favourite, and rating only to break ties. Every suggestion carries its reasons. No learning, no tracking.
- **"Not for me":** hide a suggestion, show it again, or show all again; stored on the account, included in the data export, deleted with the account.
- **Assistant:** is told the saved choices (fixed words only, never your name, email, trips or typed text) unless you switch it off in Profile. It cannot change a cost or date.
- New tests (server rules, validation, assistant line; client prefill), plus a database test file that was checked for syntax only.
- Not verified: the database test file, browser checks (G12), the live assistant's use of the preferences. The point values and altitude limits are my choices, not tested against real traveller data.
- Out of scope: machine learning, browsing tracking, booking and payments.

## v0.18.3 — Phase 14 continued: more Nepali (unreleased until you tag it)

- **Trip panels and pages (v0.18.1):** about 330 more Nepali texts and about 130 labels (interests, difficulty, times of day, trip ideas); the whole traveller side except the items listed in `docs/I18N_GUIDE.md`. The assistant window is included.
- **Server messages (v0.18.2):** the website sends `Accept-Language: ne`; `server/src/i18n/ne.js` translates known error messages and the server's own notification texts (also patterns such as "{trip} is over budget"). Unknown text, error codes and statuses never change; stored notifications are unchanged. 7 new server tests, including a scan that fails if a new error message in the code has no Nepali text.
- **Nepali place names (v0.18.3):** optional `nameNe` on destinations and attractions (models, seed data for all 10 and 81), shown for destinations when the site is in Nepali. Run `npm run seed:catalog -- --update`. Attraction names, map popups and search are not Nepali yet.
- Fixes found while doing this: a text-wrapping script broke icon maps and one comparison (`value > 0 : value < 0`); both were repaired and lint is clean.
- **Still machine-drafted and unreviewed.** Not verified: layouts in a browser, `npm run build`, the seed in your database.

## v0.18.0 — Phase 14: Nepali (unreleased until you tag it)

- Language switch (English / नेपाली) in the top bar. No new packages: the English text is the key, a missing Nepali text falls back to English (`client/src/i18n/`).
- About 450 Nepali texts: navigation, footer, sign in and up, password screens, the planning wizard, home page, saved trips, dashboard and trip page headings, budget categories, form checks, dialogs and states. See `docs/I18N_GUIDE.md` for what is not translated.
- Devanagari font loaded only for Nepali; `<html lang>` follows the choice; the choice is kept in the browser (not on the account).
- AI assistant: the chat sends `language: "ne"` and the server adds one rule to answer in Nepali (`chatBody` accepts only `en` or `ne`). Quality not verified.
- Tests: client `i18n.test.js` (7: every `t("...")` in the code has a Nepali text, placeholders match, no leftovers, fallback to English); server test for the language field.
- **The Nepali is machine-drafted and has not been reviewed by a native speaker.** Layouts in a browser were not checked.
- Not done (decided narrower than proposed): Nepali destination names (`nameNe`), translated server error messages, Devanagari digits, translated catalog content and the admin panel.

## v1.0.0-rc.1 — Phase 17: release candidate (unreleased until you tag it)

- Package versions set to `1.0.0-rc.1` (both `package.json` and lock files). Root `.gitignore` added (keeps `.env` and `backups/` out).
- README corrected (114 endpoints, new commands and features, all docs linked, not-built list).
- New `docs/RELEASE_NOTES.md`, `docs/RELEASE_CHECKLIST.md`, `docs/COMMIT_PLAN.md`.
- No code changes. The client reads no environment variables, so no `client/.env.example` is needed.
- Tag `v1.0.0` only after the release checklist passes.

## v0.17.12 — Phase 16: security and QA (unreleased until you tag it)

### Secrets
- A realistic-looking database password was found in committed test data (`tests/mongoUri.test.js`). It is replaced by an obvious fake. **If it was ever your real Atlas password, change it in Atlas now: it is still in git history, which I did not rewrite.**
- New `npm run scan:secrets` (server): looks for database URLs with real passwords, API keys and private keys in project files, and prints file and line but never the secret. Result now: none found.

### Security regression tests (offline)
- Every one of the 110 API routes is checked automatically: a fixed list of public routes, and every other route must answer 401 without a cookie. A new route cannot be added without the test noticing.
- CORS refuses an unknown origin; security headers, request size limit, malformed JSON, 404 shape, and that unexpected errors never show their message or stack.
- **Fix found by the sweep:** 401 answers on `/api/trips`, `/api/users`, `/api/notifications` and `/api/admin` lacked `Cache-Control: no-store`. `noStore` now runs before the sign-in check.
- `accountData.integration.test.js` (needs your Atlas test database; syntax-checked only): another traveller gets 404 on every per-trip route, a traveller gets 403 on admin routes.

### AI safety
- 13 offline tests with hostile text (instructions inside trip titles, notes and activity names; forged system, tool and developer roles; extra fields; prototype and `$ne` tool arguments; tool results that try to raise the call limit). `npm run ai:eval` (server) runs 12 live checks against your own model and key: **not run by me**.

### Your data
- `GET /api/users/me/export`: a JSON copy of your profile, favourites, trips, checklists, expenses and notifications. No password hash, sessions or share links.
- `DELETE /api/users/me`: deletes your account, trips, versions, notifications and sessions after you type your password again. An administrator cannot delete their own account this way. Both are rate limited.
- Profile page: new "Your data" card (download, delete with confirmation).

### Frontend tests
- `cd client && npm test`: 13 tests of pure logic (CSV and its formula guard, currency, dates, seasons, labels, what the client sends when saving a trip). No new packages. No component or end-to-end tests.

### Scripts and docs
- `npm run audit:deps` in both folders. New `docs/DEPLOYMENT_SECURITY.md`; `SECURITY_AUDIT.md` re-checked; API reference (114 endpoints); `BROWSER_CHECKLIST.md` G10; matrix; debt.
- Offline tests: 606 pass (1 skipped). Not run by me: Atlas integration tests, browser checks, the client build, `ai:eval`.

## v0.17.11 — Phase 15: advanced admin (unreleased until you tag it)

### New admin screens
- **AI usage** (`/admin/ai-usage`): period buttons (1, 7, 30, 90 days), totals, and a table per feature and result (calls, tokens, average time, fallbacks). Uses the existing `GET /admin/ai-usage`. Cost only when prices are set in `server/.env`. No question or answer text is stored.
- **System card** on the overview, from new `GET /api/admin/system`: database state, uptime, whether email and the AI assistant are configured (never the secrets), and counts of requests, server errors (5xx), rate-limit blocks (429) and failed sign-ins. **The counts are kept in server memory and restart from zero with the server.** Nothing is stored.
- **Near-duplicate names** in Data sources: names that are the same apart from spacing, punctuation or accents, or differ by one letter (names of 8 or more letters; at most 100 pairs). A report only: nothing is merged, hidden or deleted.

### Change history
- `GET /api/admin/audit-log/export.csv` (same filters, newest 10,000 lines, formula guard, Excel-friendly) and an "Export as CSV" button.
- `npm run audit:prune -- --days 365` is a **dry run**; `--yes` deletes lines older than that (minimum 30 days) and writes one line saying so (new entity `audit-log`). There is no automatic deletion: the default is to keep everything.
- Filter list gains "Risk profiles" and "Clean-ups of this history".

### Tests
- 12 offline tests: near-duplicate rules (including names that must NOT match and the cap), CSV (quoting, BOM, formula guard, limit), prune arguments and cut-off dates, the counters. `admin.phase15.integration.test.js` (admin-only access, system card, export, duplicates key) needs your Atlas test database and was syntax-checked only.

### Documentation
- New `docs/ADMIN_GUIDE.md`; `BROWSER_CHECKLIST.md` section G9; API reference (112 endpoints), matrix, debt D11 and D16 closed.

## v0.17.10 — Phase 2: UI/UX (unreleased until you tag it)

### Colour contrast (computed, WCAG AA 4.5:1)
- Muted text was #94a3b8 (2.56:1 on white): now #627286 (4.56:1 on the page, 4.92:1 on cards). Secondary text #64748b (4.41:1 on the page) is now #566579 (5.51:1).
- New tokens `--color-primary-solid` and `--color-danger-solid` (with hover and active) for backgrounds that carry white text. Same colours as before in light mode. In dark mode white on the primary button was 3.74:1 and on danger 3.76:1; now 5.47:1 and 4.83:1. Dark-mode danger text is #f87171 (5.81:1 on its soft background; was 4.27:1).
- Moved to the solid tokens: primary and danger buttons, chat launcher, send button and own bubble, active pagination, active sidebar link, topbar badge, active filter tab, lit journey tile, active chips, festival month, step numbers, call-to-action band, itinerary timeline marker, option-card check.
- All 23 pairs listed in `docs/DESIGN_SYSTEM.md` pass. Hover, disabled and focus states, images and gradients were not measured.

### Trip page
- "On this page" bar (`TripSectionNav`): 12 links to the sections of the trip page, sticky under the top bar, scrolls sideways on small screens, hidden when printing. Nothing was moved, hidden or reordered; sections only gained wrapper ids.

### Small fixes
- `--font-weight-normal` did not exist (two rules in `explore.css`): now `--font-weight-regular`. A fallback to an undefined `--color-surface-alt` now uses `--color-bg`.
- The 404 page now has a page title and a level-1 heading (`EmptyState` accepts `headingLevel`).

### Documentation
- New `docs/DESIGN_SYSTEM.md` (rules and the contrast table); `BROWSER_CHECKLIST.md` section G8 (light and dark, 360/768/1280 px, keyboard, 200% zoom, screen reader).

### Not verified
- No browser run: the client build cannot run in the build environment (missing native binding), so only lint passed. Layouts, the sticky bar's offset, and the dark-mode look are for you to confirm with G8.

## v0.17.9 — Phase 13: trip readiness (unreleased until you tag it)

### Readiness check
- `GET /api/trips/:id/readiness`: a checklist of items, each *ready*, *to do*, *needs attention* or *not known*, with a reason, and one overall status: *Ready*, *Almost ready*, *Not ready yet* (or *over* once the trip has ended). **There is no 0 to 100 number.**
- Built from what the system already holds: plan fit and risk class, plan cost against budget, packing list (open items; attention within 3 days of leaving), permits (ticked on the packing list), weather (only within the 16-day forecast window; unknown is "not known" and never blocks), spending against budget (only once there is some).
- Four things the traveller confirms themselves (transport, places to stay, ID and visa, insurance) are stored on the trip and clearly marked "You confirm": TripSathi does not check them. `PUT /api/trips/:id/readiness` saves them without creating a new version.
- Rules and thresholds are in one file, `services/readiness.js` (`READINESS_RULES`). Up to 2 "to do" items still counts as almost ready.

### Calendar export
- `GET /api/trips/:id/calendar.ics` (owner only): one all-day event for the trip and one per day listing the activities. RFC 5545: CRLF lines, folding at 75 octets, escaped text, all-day end date = the day after. UIDs are stable, so importing again updates instead of duplicating. No alarms, attendees or account details.

### Reminder
- One new reminder, "not ready yet", sent once per trip when the trip is still *not ready* 3 days or less before leaving. Same mechanism as the other reminders (no scheduler).

### Offline (read only)
- Web app manifest, icons (made from the existing favicon design) and a small service worker (`client/public/sw.js`): the app opens offline, built files are kept after first use, and the trip page you opened is kept as a **read-only saved copy**, used only when the network fails and labelled "Showing your last saved copy".
- No offline editing and no syncing. Weather, maps and the assistant need internet. Saved copies are deleted on login, logout and ended sessions. The service worker is registered in production builds only.

### Tests
- 21 offline tests: every readiness rule at its boundary (for example 3 days vs 4 days for packing, 44,999 vs 45,000 spent, 50,000 vs 50,001 cost), the overall status rule, the reminder, and the .ics format (CRLF, folding with multi-byte characters, escaping, end dates, stable UIDs, file names). `readiness.integration.test.js` needs your Atlas test database (syntax-checked only here).

## v0.17.8 — Phase 12: advanced what-if (unreleased until you tag it)

### New levers
- **Departure date:** a what-if can move the trip to another date. Costs do not change (the plan is not re-planned); season, altitude and risk are checked again for the new date.
- **Places:** add, remove or swap places (1 to 4, from the catalog). This re-plans the itinerary like days, intensity and pace already do, and says so. Manual edits are not kept.
- `getScenarioDefaults` now includes `departureDate` and `destinationIds`. Callers that send neither keep the trip's own, so older requests still work. Only NEW places are checked against the catalog, so a trip can still be adjusted when one of its places was hidden later.

### Results
- Every simulation now also returns **risk** (class before and after, new and resolved problems, permits) and **emissions** (indicative kg CO2e of travel between places), next to the existing cost and fit.
- **Emissions are indicative only:** UK Government (Defra) 2024 emission factors used as a stand-in (coach 0.02717 kg per passenger-km, car 0.17 kg per vehicle-km, domestic flight 0.27257 kg per passenger-km), applied to the stored leg distances. Flight distance is estimated from the road distance. Local taxis, stays and food are not counted. Nepal-specific factors are not available to us.

### Scenario board and sensitivity
- `POST /api/trips/:id/simulate/compare`: up to 4 scenarios run together against one trip (nothing saved); returns the current plan and one row per scenario with total, budget left, fit, risk, emissions, reasons and a ready-to-save scenario.
- `GET /api/trips/:id/sensitivity`: the saved plan at budgets from -30% to +30%; the minimum budget (the plan's cost; one rupee less is over budget) and the comfort budget (cost divided by 0.9, the scoring rule).
- Screens: date and places controls plus risk and emissions in the simulator; "Compare scenarios" board; "If the budget changes" table.

### Tests
- 22 offline tests with hand-calculated expectations (date shift keeps cost 36,225 and moves the return date, sensitivity rows 31,500 to 58,500, minimum budget 36,225 and comfort budget 40,250, emission arithmetic, input limits, the saved trip is never modified). `whatIfAdvanced.integration.test.js` needs your Atlas test database. One existing what-if test was updated for the two new default fields.

## v0.17.7 — Phase 7: AI companion (unreleased until you tag it)

### Trip assistant (signed-in only)
- `POST /api/ai/chat` accepts an optional `tripId`. The server reads the owner's trip itself; the browser sends only the id. A trip that is not the signed-in user's is "not found" and the model is never called. Without sign-in a trip chat is refused (401). The visitor chat is unchanged.
- The assistant gets the trip facts (dates, plan, budget and cost parts from `getTripCosts`) and six **read-only tools**: trip summary, costs, risks and permits, weather check, other ways to plan it, alternatives. A tool has no trip or user argument: both always come from the session. Arguments are checked with Zod, results are trimmed, at most 3 tool calls per reply, and an unknown tool is never run.
- The assistant cannot change a trip. It suggests changes in words and points to the existing buttons (Weather check Apply, optimizer, what-if, Edit).
- If the model or its tool support fails (provider error), it answers once more without tools from the same trip facts. A rejected key, a timeout or "AI off" is not retried.
- Text the traveller typed (title, notes, activity names) is flattened, cut, quoted and labelled as data in the prompt.
- Tool calling is implemented for both providers (OpenAI-compatible and Anthropic) in `llm.js`.

### Usage tracking (D16 fixed)
- New `aiusages` collection: user (or visitor), feature, model, token counts when the provider reports them, time taken, ok or error, tools used, fallback. **No question or answer text is stored.** Lines are deleted after 90 days.
- New `GET /api/admin/ai-usage?days=` (admin): calls, tokens and average time per feature. Cost is estimated only if you set `AI_PRICE_INPUT_PER_1K` and `AI_PRICE_OUTPUT_PER_1K` in `server/.env`; otherwise token counts only.

### Screens
- On a saved trip's page the chat opens as "Ask about this trip" with trip questions, shows which sources it checked, has a "Clear conversation" button, and says chats are not saved on the server. A different trip starts a new conversation.

### Tests
- 27 offline tests: both provider message formats, the loop (cap, invented tools, error leaks, long results), tool argument checks, prompt-injection cases, the fallback rules, the request shape and cost estimate. `ai.tripChat.integration.test.js` needs your Atlas test database.
- What the tests show: the code does not trust the model (it cannot widen access, pick another trip or user, or run more than allowed). They cannot prove the model itself never says something wrong.

## v0.17.6 — Phase 6: weather-aware replanning (unreleased until you tag it)

### Weather rules (no AI)
- New `server/src/services/planner/weather/`: each trip day inside the 16-day forecast is rated **good**, **take care** or **poor** from rain, rain chance, thunderstorms, wind gusts, snow and heat. Every threshold is in `constants.js`. Rain uses the India Meteorological Department daily classes (moderate from 15.6 mm, heavy from 64.5 mm); wind, snow, heat and the rain-chance rule are TripSathi's own planning choices, not safety standards.
- Only outdoor activities (nature, adventure, wildlife, photography, trekking) are treated as weather-sensitive.
- The weather request now also asks Open-Meteo for wind gusts and snowfall.

### Suggested changes (never automatic)
- For a poor day with an outdoor activity the plan proposes (a) moving it to the nearest good day in the same destination with room, or (b) replacing it with an indoor or lower-exposure activity within the trip's intensity limit and not already in the trip.
- New `GET /api/trips/:id/weather-plan` (ratings and proposals; read only) and `POST /api/trips/:id/weather-plan/apply`. Applying rebuilds the proposal from the latest forecast, refuses a stale one (`PROPOSAL_STALE`), and saves through the normal edit path, so it is a new version that can be restored. Costs come from the existing cost function. Weather is never added to the cost.
- Beyond 16 days, or when the service is down or the destination has no location, the panel says so and makes no proposals. Typical (past-years) weather is never used for ratings.
- "Weather check" panel on the trip page.

### Alert
- An in-app notification when a poor day with an outdoor activity falls within the next 7 days (one per set of affected days; checked in the background when notifications are read, at most every 15 minutes). No email or push. No scheduler yet (D9).

### Tests
- 28 offline tests: every rating rule at its boundary, proposals, applying a move and a swap (and the cost effect), forecast windowing, failure handling, alerts. `weatherPlan.integration.test.js` needs your Atlas test database; the one existing weather integration test was updated for the new fields.

## v0.17.5 — Phase 5: feasibility and risk (unreleased until you tag it)

### Risk and feasibility
- New `server/src/services/planner/risk/`: season (reads every destination's best-season text), altitude and acclimatisation (rule of thumb from the CDC Yellow Book and Wilderness Medical Society guidance, kept in one constants file), closures, hazards and permits.
- Each trip gets a risk class (low, moderate, high, severe) with reasons, better months and a list of permits to arrange. Permit costs are not included anywhere.
- Hard (infeasible): a destination marked closed in the trip's months, and an extreme ascent (4,000 m or more with fewer than half the days needed). Everything else is soft. Nothing blocks saving.
- The shared score's `seasonFit` and `riskPenalty` are now real; the presets gained weights for them.

### Data
- New `riskprofiles` collection and `npm run seed:risk`: 32 **draft** profiles written from general knowledge. All are stored as estimated and need your review. Admins edit and verify them under Data sources > Risk profiles (with source, date and change history).
- Data quality report: counts risk profiles and high destinations without one.

### API and screens
- New `GET /api/trips/:id/feasibility`; the plan preview now includes `feasibility`. New admin routes for risk profiles (102 endpoints in total).
- New "Risks and permits" panel on the trip page and in the review step. New admin tab "Risk profiles".

### Tests
- Offline tests for the season reader (all 15 real patterns), the altitude formula (hand-calculated), every rule at its boundary, determinism and the draft data. One new integration test (`risk.integration.test.js`) needs your Atlas test database.
- Found by the tests and fixed: the risk class of a trip was one step too low (moderate showed as low).
- Two Phase 4 tests that said season and risk were "not applicable yet" were updated to the new behaviour.

## v0.17.4 — Phase 4: optimization (unreleased until you tag it)

### Scoring module
- New `server/src/services/planner/scoring/`: one deterministic, explainable judge of a plan, used by the optimizer, alternatives, what-if and compare (debt D7).
- A plan is **feasible**, **less-suitable** or **infeasible**, with a reason for every rule it breaks. Thresholds and priority presets are constants in one file.
- The score covers budget, travel time, interests, comfort and data quality. Season and risk are not used until Phase 5. It is always labelled as based on estimates.

### Tools
- Optimizer: every option has a class, score and reasons; new "best match for your priority" option. Old options are unchanged.
- Alternatives: swaps and stays report how the score changes and are ordered by it.
- What-if: returns scores before and after. Compare: returns a fit result for each trip and which fits better.
- Optional `priority` (balanced, budget, comfort, interests) on `/optimize`, `/alternatives`, `/simulate` and `/compare`.

### Interface
- Class badge and "Why this rating" in the optimizer, a "Fit for your needs" box in What-if and a "Fit" group in Compare. Travellers see the class and reasons, not the number.

### Tests
- 51 new offline tests (formula values worked out by hand, one test per rule at its boundary, monotonic budget, determinism over 100 runs, 10 sample trips). One new integration test (`scoring.integration.test.js`) needs your Atlas test database.
- Found and fixed while testing: a share exactly on a threshold (9.6 / 12 hours) was missed because of floating-point rounding.

## v0.17.3 — Phase 3: data intelligence (unreleased until you tag it)

### Park entry fees
- New `protectedareas` collection, loaded unchanged from the fee CSV with `npm run seed:parks`. The destination links are an editorial mapping in `server/data/seed/protected-area-links.json` and need your review.
- The traveller chooses a nationality (Nepali, SAARC, foreigner; default Nepali). The trip stores a fee snapshot; the cost appears as its own "Park entry fees" line, once per area per adult, children under 10 free. VAT is not included.
- Every fee is stored as "awaiting verification": sources disagree (older NTB PDFs and the CSV differ for Chitwan and Annapurna), so a person must check each against an official source.
- Planner version 2. Trips made before this have no fee snapshot until regenerated.

### Route legs
- New `routelegs` collection (`npm run seed:routes`). The planner uses a stored leg first and falls back to the old rules. Seeded legs give exactly the same numbers as before (proved by a test).
- `npm run routes:compute` can add map-based distances (preview by default). Not tested against the live service.

### Verification, audit and quality
- Admins can mark park fees and route legs verified with a named source and date. "Verified" needs a real source and a date that is not in the future.
- New audit log of admin changes and a read-only "Change history" page.
- New `GET /admin/data-quality`, `npm run data:quality` and a "Data quality" tab.
- 10 new admin endpoints (API total 98). New admin pages: Data sources, Change history.

### Tests
- New offline tests for park fees, the protected-area model, route legs and the audit log. Three new integration tests (`parkFees`, `routeLegs`, `admin.data`) need your Atlas test database.

## v0.17.2 — Phase 1: architecture and documentation (unreleased until you tag it)

### Documentation
- New: `docs/ARCHITECTURE.md`, `DATABASE.md` (with relationship diagram), `API_REFERENCE.md` (88 endpoints), `ENVIRONMENT.md`.
- New designs, not built yet: `docs/DATA_MODEL_ROUTES.md` (route data, D6) and `docs/SCORING_INTERFACE.md` (scoring module, D7).
- README lists the documents. `docs/TECHNICAL_DEBT.md` marks D6 and D7 as designed.

### Repository
- New `.gitattributes`: text files use LF, which ends the mixed line-ending noise between Windows and Linux.
- `server/.gitignore` now ignores `body.json` (a local curl test file).

No application code changed in this phase.

## v0.17.1 — Phase 0.5: housekeeping

### Security and dependencies
- Locked `mongoose` 9.13.6 and `mongodb` 7.9.1, which clears the server's 2 known vulnerabilities (`npm audit --omit=dev`: 0).
- Added `nodemailer` (^10.6.8) so password-reset and verification emails can be sent in production.

### AI limits
- The AI assistant now has separate hourly allowances. Visitors (counted by IP address): 10 chat messages and 5 "describe your trip" requests. Signed-in users (counted per account): 60 and 30.
- A visitor who runs out is told to sign in for more. Sign-in is not required for either feature.
- New `optionalAuth` middleware: a valid session is recognised, and a missing or bad one is treated as a visitor.

### Tools
- `server/scripts/testMail.js`: sends one test email and shows the SMTP settings without printing the password.
- `server/scripts/testAi.js` (added earlier): checks the AI settings, and `--models` lists usable models.

### Clean-up
- Removed the unused `server/src/services/ai/anthropic.js`.
- Replaced the deprecated `new: true` with `returnDocument: "after"` in `favorites.service.js`.
- Fixed formatting in `app.js` and `authRateLimiters.js`.

### Documentation
- `docs/` now holds the Phase 0 audit (six documents) and `BROWSER_CHECKLIST.md`.
- README: email checking, AI limits.

### Tests
- New `tests/aiLimits.test.js` (9 tests, runs without a database).
- New `tests/ai.limits.integration.test.js` (4 tests, needs the test database).

## v0.17.0 — Checkpoint

The working version before Phase 0.5: accounts, catalog (100 destinations, 302 attractions), planner, trip tools, AI helpers, budget optimizer, admin panel, dark mode, phone tab bar, festival calendar. 476 server tests passing; client build succeeds. Tagged `v0.17.0`; backup branch `backup/v0.17.0-2026-12-19`.
