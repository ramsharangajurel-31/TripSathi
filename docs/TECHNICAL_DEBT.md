# TripSathi — Technical Debt (Phase 0)

Audit version: v0.17.0 · Date: 2026-12-19

Effort: S = under half a day, M = 1 to 2 days, L = several days. Priority: P1 do before public use, P2 do during the roadmap, P3 when convenient.

## 1. Delivery and repository

| ID | Debt | Priority | Effort |
| --- | --- | --- | --- |
| D1 | **Fixed in v0.17.0** (commit, tag and backup bundle made). Was: 120 files uncommitted (72 modified, 48 new). The last five commits are all titled "Updated". There is no tag and no changelog. A mistake now cannot be rolled back cleanly | P1 | S |
| D2 | No `docs/` content, no server README, no API reference, no environment-variable reference | P2 | M |
| D3 | `package.json` versions are `1.0.0` (server) and `0.0.0` (client); they do not match the roadmap's v0.17.0 | P3 | S |

## 2. Backend

| ID | Debt | Priority | Effort |
| --- | --- | --- | --- |
| D4 | **Fixed in Phase 0.5** (lockfile updated; run `npm install` and `npm test`). Was: `mongoose` and `mongodb` known vulnerabilities (SECURITY_AUDIT.md, S1) | P1 | S |
| D5 | **Partly fixed in Phase 0.5**: `nodemailer` is declared; a real SMTP account and `node scripts/testMail.js` are still needed | P1 | S |
| D6 | **Design done in Phase 1** (`DATA_MODEL_ROUTES.md`); data work in Phase 3. Road and flight data: 5 road pairs and 5 flights only; other pairs priced through Kathmandu. Needs a pairwise route table or distance matrix for the 100 destinations | P1 for accuracy | L |
| D7 | **Built in Phase 4** (`planner/scoring/`). The optimizer, alternatives, what-if and compare share one score. Remaining: the generator still picks activities by sort and trim; season and risk components wait for Phase 5 | P2 | L |
| D8 | `loadCatalog()` queries the database on every plan, chat and extraction request | P2 | S |
| D9 | Reminders are generated only when a user opens notifications; no scheduler | P2 | M |
| D10 | Rate-limit counters are in memory | P3 until more than one instance | M |
| D11 | **Fixed in Phase 3.** `AuditLog` model, `audit.service.js`, admin "Change history" page. Retention and export added in v0.17.11 (manual, keep-forever default) | P2 | Closed |
| D12 | **Fixed in Phase 0.5.** Was: `new: true` is deprecated in Mongoose (warnings appear in test output); use `returnDocument: "after"`. Found in `services/favorites.service.js` (2 places) | P3 | S |
| D13 | **Fixed in Phase 0.5** (file removed) | P3 | S |
| D14 | **Fixed in Phase 0.5.** Was: formatting slips: a mis-indented `express.json` line in `app.js`; duplicated comments and uneven indentation in `authRateLimiters.js` | P3 | S |
| D15 | Not a defect: the single `console.log` in `services/mailer.js` is intentional (it prints the development email). Keep it | n/a | n/a |
| D16 | **Fixed in Phase 7.** `AiUsage` records calls (tokens when the provider reports them, time, status, tools; no text). Admin AI usage page added in v0.17.11 | P2 | Closed |

## 3. Data

| ID | Debt | Priority | Effort |
| --- | --- | --- | --- |
| D17 | 0 of 100 destinations, 302 attractions and all activities are verified; all are "TripSathi editorial estimate" | P1 for honesty, P2 to fix | L (ongoing) |
| D18 | 30 destinations and 198 attractions have no coordinates; the Wikidata lookup found 1 of 58 | P2 | M |
| D19 | 5 destination photos await approval (Patan, Limi Valley, Bhojpur, Gotihawa, Dhorpatan) | P3 | S |
| D20 | **Partly done.** Phase 5 added draft risk profiles and permit notes (no fees). Still missing: accommodation, restaurants, transport providers, live advisories; festivals exist only as front-end data | P2 | L |
| D21 | Only 10 destinations have hand-written activities (40 in the seed). The other 90 rely on derived "Visit ..." activities, which are generic. Activity quality, costs and seasons need review | P2 | L |

## 4. Frontend

| ID | Debt | Priority | Effort |
| --- | --- | --- | --- |
| D22 | No component, end-to-end or accessibility tests (client logic tests exist since v0.17.12). 264 files, about 38,900 lines | P2 | L |
| D23 | Two overlapping data hooks: `useResource` (6 files) and `useServerQuery` (20 files) | P3 | M |
| D24 | The new screens added recently (dark mode, tab bar, festival calendar, optimizer card, chat, admin import and bulk actions) have been linted and built but not tested in a browser at all widths (BROWSER_CHECKLIST G8 added at v0.17.10 to close this; still needs your run) | P1 | S |
| D25 | Festival months are approximate (`data/festivals.js`) and are not source-cited | P2 | S |
| D26 | ~~No service worker, manifest, or offline fallback~~ Fixed in v0.17.9 (read-only saved trip copy). Open: untested in a real browser here; no offline editing; icons are generated from the favicon design | P3 | S |
| D27 | No translation layer; strings are inline | P3 (Phase 14) | L |
| D28 | Hero image is an SVG placeholder; `hero.jpg` is missing | P2 | S |

## 5. Operations

| ID | Debt | Priority | Effort |
| --- | --- | --- | --- |
| D29 | No deployment configuration, no CI, no monitoring, no documented backup or restore | P1 before launch | M |
| D30 | Sitemap is produced only by a manual script run | P3 | S |
| D31 | Tests that need the live database cannot run in CI without an Atlas test database or an in-memory MongoDB | P2 | M |

## 6. Quick wins (about one day in total)

D4, D5, D12, D13, D14, D8, D1 (D1 is now done: see CHANGELOG once added).
