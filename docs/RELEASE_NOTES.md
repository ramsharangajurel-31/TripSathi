# TripSathi 1.0.0-rc.1 — release notes

A release candidate: feature-complete for the agreed scope, **not yet verified end to end by running it**. Tag `v1.0.0` only after `RELEASE_CHECKLIST.md` passes.

## What TripSathi is
A planning and decision-support website for trips in Nepal: places, dates, group and budget in; a day-by-day itinerary with cost estimate, route, weather, risk notes and alternatives out. No booking, no payments, no live prices.

## What was added since v0.17.0
| Version | Phase | Summary |
| --- | --- | --- |
| 0.17.1 | 0.5 | Dependency fixes, email, lower AI limits for visitors, clean-up |
| 0.17.2 | 1 | Architecture, database, API and environment documents |
| 0.17.3 | 3 | Data intelligence: park fees, risk profiles, route legs, data-quality checks |
| 0.17.4 | 4 | Budget optimization (36 fixed combinations) and sensitivity |
| 0.17.5 | 5 | Feasibility and risk notes in plain words (no hidden score) |
| 0.17.6 | 6 | Weather-aware replanning |
| 0.17.7 | 7 | AI companion with read-only tools; the backend stays authoritative |
| 0.17.8 | 12 | Advanced what-if scenarios and boards |
| 0.17.9 | 13 | Trip readiness, `.ics` calendar export, reminders, read-only offline copy |
| 0.17.10 | 2 | UI/UX: contrast (WCAG AA computed), section bar, design system |
| 0.17.11 | 15 | Admin: AI usage, system card, duplicates report, audit CSV, prune script |
| 0.17.12 | 16 | Security tests, secret scan, hostile-AI tests, account export and deletion, client logic tests |

Per-version detail: `CHANGELOG.md`.

## Tests (what was actually run)
- Server offline tests: **606 pass, 1 skipped, 0 fail** (run on the build machine without a database).
- Client logic tests: 13 pass. Client lint clean.
- `npm audit --omit=dev`: 0 vulnerabilities (server and client) at v0.17.12.
- `scan:secrets`: none found.

## NOT verified (you must run these)
- Atlas integration tests (`*.integration.test.js`): syntax-checked only.
- `npm run build` for the client (the build machine could not run it).
- The whole browser checklist (G4 to G10 and earlier), including offline mode and the service worker.
- Real email (SMTP), live AI answers (`npm run ai:eval`), live Open-Meteo weather.
- Seed scripts and `npm run data:quality` against your database.

## Known limits
- No booking, payments or live prices (by design).
- Nepali (Phase 14, v0.18.3) covers the traveller screens, server messages and destination names; catalog descriptions, emails and the admin panel stay English. It is machine-drafted and unreviewed. All four optional modules are built (8 to 11, v0.19.0 to v0.22.0); each is described in the changelog with what is not verified.
- Rate limits and admin counters are in server memory (reset on restart; one instance only).
- Weather forecasts reach 16 days ahead; destinations without a map location get no weather.
- Estimates are estimates: costs come from catalog data and fixed rules, not live prices.
- Third-party terms (map tiles, weather, AI provider) must be checked before public use (S7).
- No component or end-to-end tests.
- Client dates use the browser's local time; the server uses Nepal time.

## Security reminder
A realistic-looking database password was once committed in a test file (replaced in v0.17.12). It remains in git history. If it was ever real, change it in Atlas.
