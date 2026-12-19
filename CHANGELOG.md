# Changelog

All notable changes to TripSathi. Versions follow the roadmap in `docs/ENHANCEMENT_ROADMAP.md`.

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
