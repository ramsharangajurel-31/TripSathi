# TripSathi — Project Audit (Phase 0)

Audit version: v0.17.0
Date: 2026-12-19
Scope: the existing TripSathi project (`client/`, `server/`), read-only. No application code was changed. The only files added are the six documents in this `docs/` folder.

## 1. How this audit was done

| Check | Method | Result |
| --- | --- | --- |
| Project structure, routes, models, indexes, dependencies | Read the source | Done, see ARCHITECTURE_REVIEW.md |
| Backend tests | Re-ran in an isolated environment that cannot reach MongoDB Atlas | 176 offline tests run: 175 pass, 0 fail, 1 skipped (the "no AI key" test skips because a key is set) |
| Backend tests, full suite | Output pasted by the project owner from their own machine, which can reach Atlas | 476 of 476 pass. **Not independently re-run:** about 300 of these tests need the live test database |
| Frontend lint | `eslint src` | Clean, exit code 0 |
| Frontend production build | Output pasted by the project owner | Succeeds, 705 modules. **Not independently re-run** (the build cannot run in the audit environment) |
| Dependency vulnerabilities | `npm audit --omit=dev` | Client: 0. Server: 2 (1 high, 1 moderate), both fixable, see SECURITY_AUDIT.md |
| Behaviour in a browser | Not done in this audit | The owner has used the running app and sent screenshots; no automated browser tests exist |

Nothing in this audit claims a feature works unless it is covered by a passing test, was seen working by the owner, or is marked otherwise in FEATURE_COMPLETION_MATRIX.md.

## 2. The project in numbers

| Item | Count |
| --- | --- |
| Server source | 121 files, about 9,990 lines |
| Server tests | 81 files (23 need the live database), about 9,110 lines |
| Server scripts | 17 files |
| Client source | 264 files, about 38,890 lines |
| REST endpoints | 88 across 15 route files |
| Mongoose models | 8 (Activity, Attraction, Destination, Notification, RefreshToken, Trip, TripVersion, User) |
| Destinations / attractions / activities in the seed | 100 / 302 / 40 |
| Frontend tests | **0** |
| End-to-end tests | **0** |
| Git state | 120 files with uncommitted changes (72 modified, 48 new). Last commits are all titled "Updated" |

## 3. Overall assessment

The backend is the strongest part of the project. It is modular, validated with Zod on every route, covered by an unusually thorough test suite, and handles authentication carefully (rotating refresh tokens, hashed reset tokens, role checks on every request).

The weakest parts are:

1. **Travel route data.** The planner knows road distances only from Kathmandu (one number per destination), plus 5 hand-entered road pairs and 5 flight routes. Any other pair is priced as a trip through Kathmandu. For the 90 nationwide destinations the distances are editorial estimates.
2. **Data trust.** All 100 destinations, 302 attractions and every activity are marked as sample estimates. None is verified. 30 destinations and 198 attractions still have no map coordinates.
3. **"Optimization" is shallow.** The generator ranks activities with a simple sort and fits them to the budget by dropping the most expensive ones. The budget optimizer tries 36 fixed combinations of stay, transport and pace. There is no objective function, no weights, no constraint classification and no route optimization beyond nearest-neighbour.
4. **No automated frontend or browser tests.** All UI behaviour rests on manual checking.
5. **Email is not wired for production.** Password-reset and verification emails are only printed in development and kept in memory in tests. `nodemailer` is not installed.

## 4. Corrections to the reported feature list

The brief says to treat reported features as unverified. These statements in the brief are not exact:

| Reported | Actual |
| --- | --- |
| "40+ activities" | The seed file holds 40 activities for 10 destinations. The other destinations get up to 4 simple "Visit ..." activities created from their attractions by `npm run seed:activities`; that script now reports 0 to add, which means every destination already has at least one. The real total in the database **could not be checked from the audit environment** and should be read from the admin Activities page |
| "CSV import and export" | Export exists on every admin table. **Import exists only for map coordinates** (destinations and attractions). There is no general bulk import of records |
| "Rate limits" for AI (earlier described as per user) | The AI limit is **per connection (IP address)**, 40 requests per hour, kept in server memory. Visitors who are not signed in can use the AI routes |
| "Notifications and reminders" | Reminders are created when the user's notification list is requested. There is no background job, so a reminder appears only after the user opens the app |
| "Weather forecasting and historical weather" | Works through Open-Meteo, tested with a stubbed service. Open-Meteo's free tier is for non-commercial use |
| "Route visualization" | Works, but uses the public OSRM demo server and free OpenStreetMap tiles, neither suitable for production traffic |
| "Existing documentation" | Root and client READMEs exist. There is **no server README**, no API documentation, no changelog |

## 5. What is genuinely complete

- Account system: register, sign-in, rotation of refresh tokens with replay detection, email verification, password reset, profile, password change, deactivation.
- Catalog browsing and admin management of destinations, attractions, activities, users.
- The planner and its verified sample totals (NPR 36,225, 69,300, 36,750).
- Trip editing with optimistic concurrency, version history and restore.
- Sharing, copying, duplicating, checklist, spending tracker, what-if, compare, alternatives, notifications.
- Two AI features that work with a real provider (the Ask chat was seen working with Groq).

## 6. Duplicates and unnecessary parts

| Item | Note |
| --- | --- |
| `server/src/services/ai/anthropic.js` | Unused stub re-exporting `llm.js`. Safe to delete |
| `useResource` (6 files) and `useServerQuery` (20 files) | Two overlapping data-fetching hooks on the client |
| `reminders.js` and `reminders.service.js` | Not duplicates: one holds pure logic, one holds database work. Names are confusing |
| Dependencies | No unused dependency found. `nodemailer` is missing rather than extra |

## 7. Decisions needed before Phase 1

See ENHANCEMENT_ROADMAP.md, section 6.
