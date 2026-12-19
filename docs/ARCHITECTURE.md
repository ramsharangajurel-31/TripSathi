# TripSathi — Architecture

Status: describes the code at v0.17.1. Where this file and the code disagree, the code is right; please fix this file.

## 1. The big picture

```
Browser (React 19 + Vite)
   │  /api/*  (Vite proxy in development)
   ▼
Express 5 server (Node 22)
   │  routes → validators (Zod) → controllers → services → models (Mongoose)
   ▼
MongoDB Atlas          Outside services (all optional, all called from the server only):
                         Open-Meteo (weather)   OSRM (road routes)
                         SMTP server (email)    LLM provider (AI helpers)
```

- One server, one database. No microservices, no queue, no cache server.
- The browser never talks to an outside service directly. Keys (AI, SMTP) live only in `server/.env`.
- Every amount is in Nepali rupees (NPR), stored as whole numbers.

## 2. Server layers (`server/src/`)

| Layer | Folder | Job |
| --- | --- | --- |
| Entry | `server.js`, `app.js` | Starts the server, builds the app: logger, helmet, CORS, health route, global rate limit, JSON parser (250 kb), cookies, API router, 404 and error handlers. |
| Config | `config/` | `env.js` checks every setting with Zod and stops the server at start-up if one is wrong. `db.js` connects to MongoDB. |
| Routes | `routes/` | One file per feature, mounted in `routes/index.js`. Each route lists its middleware in order. |
| Middleware | `middleware/` | `auth.js` (`requireAuth`, `optionalAuth`, `requireRole`), rate limiters, `validate.js`, `noStore.js`, `errorHandler.js`, `requestLogger.js`. |
| Validators | `validators/` | Zod schemas for body, query and params. Bad input is stopped here. |
| Controllers | `controllers/` | Thin: read the request, call a service, send the response in the standard shape. |
| Services | `services/` | All the logic: planner, auth/session, trips, admin, weather, maps, AI, mail, reminders. |
| Models | `models/` | Mongoose schemas with their own validation and indexes. |
| Utils | `utils/` | Small helpers: errors, pagination, cookies, tokens, password, phone, slug. |

Standard response shapes: success `{ "success": true, "data": … }`; failure `{ "success": false, "error": { "code", "message", "details?" } }`.

## 3. Request flow (example: saving a trip)

1. `POST /api/trips` → global rate limit (300 per 15 min per IP) → JSON parser → cookie parser.
2. `requireAuth` reads the `ts_access` cookie, checks the signed token, then **loads the user from the database** (so a deactivated user or a changed password stops working at once).
3. `limiters.tripCreate` (60 per hour), then `validate({ body })` (Zod).
4. Controller → `trips.service` → planner builds the trip from the catalog → model validation → saved, a `TripVersion` snapshot is written.
5. Errors anywhere go to the one `errorHandler`.

## 4. Authentication

- Two httpOnly cookies: `ts_access` (15 minutes) and `ts_refresh` (7 days). Nothing is kept in the browser's storage.
- Refresh tokens rotate on every use. Only a SHA-256 hash is stored. Using an old token ends the whole login family (replay detection), with a short grace window for parallel requests.
- Each user has a `tokenVersion`. Changing the password raises it, which ends all sessions.
- Roles: `user` and `admin`. `/api/admin/*` needs both `requireAuth` and `requireRole("admin")`.
- Passwords: bcrypt (cost 12). Password-reset and email-verification links store only a hash and expire.

## 5. The planner (`services/planner/`) — the core

Rule-based and deterministic: the same input always gives the same plan. No AI is involved.

| File | Role |
| --- | --- |
| `options.js` | All fixed numbers: trip limits (1–4 destinations, up to 30 days, budget 5,000 to 10,000,000), cost rules (child = 50 %, miscellaneous = 5 %), accommodation factors, transport cost per km and speed, 5 flight routes, 5 road overrides. |
| `catalogLoader.js` / `catalog.js` | Reads **active** destinations and activities from MongoDB on every call and builds a lookup. Hidden records never reach a plan. |
| `route.js` | Orders destinations (nearest-neighbour) and prices each leg. A leg is resolved in this order: stored `RouteLeg`, then the 5 road overrides, then the destination's `fromKathmandu`, then via Kathmandu. Each segment carries its `basis` and `verificationStatus`. |
| `parkFees.js` | Takes the fee snapshot onto the trip and works out the park-fee total from the traveller's nationality. Shown as its own line, outside the 5 % miscellaneous buffer; VAT is not included. |
| `generator.js` | `validateRequirements` then `generateTrip`: picks activities per day and slot for the chosen interests, intensity and pace, and trims costly ones to fit the budget. |
| `costs.js` | One function, `getTripCosts`, that every other part uses for totals (transport, stay, food, activities, park fees, miscellaneous). |
| `scoring/` | The shared judge of a plan: `scoreTrip`, `classifyTrip`, `rankTrips`. Pure and deterministic. `constants.js` holds every threshold and the priority presets, `components.js` the score parts, `constraints.js` the rules that decide *feasible / less-suitable / infeasible*. See `SCORING_INTERFACE.md`. |
| `risk/` | Trip risk and feasibility checks: season (reads each destination's `bestSeason` text), altitude and acclimatisation, closures, hazards and permits from the `RiskProfile`. `constants.js` holds the thresholds and the source of the altitude rule. Pure and deterministic. |
| `weather/` | Weather-aware replanning: `rules.js` rates a forecast day, `replan.js` builds the weather plan (ratings and move/swap proposals) and turns a proposal into an edit, `alerts.js` decides the in-app alert. Pure. `services/weather/tripForecasts.js` collects the forecast per destination (the network part, injectable for tests). |
| `feasibility.js` | `getFeasibility`: the risk report plus the shared score's class, for one trip. Read only; never blocks saving. |
| `optimizer.js` | Tries every stay, transport and pace, picks best-value, cheapest, closest and best-fit (by the shared score). |
| `alternatives.js` | Activity swaps, cheaper destinations, accommodation options. Swaps and stays say how the shared score changes. |
| `whatIf.js` | Simulates a change (dates, places, days, travelers, budget level, transport, intensity …) and returns before, after and the difference, plus before and after scores (`scoreScenario`). A new date adjusts; new places, days, intensity or pace re-plan. |
| `whatIfExtras.js` | Read-only extras built on `simulateTrip`, `getFeasibility` and `scoreTrip`: `compareRisk`, `describeSimulation` (scores, risk, emissions), `runScenarioBoard` (up to 4 scenarios), `getSensitivity` (the plan at other budgets). |
| `environment.js` | Indicative emissions of travel between places, with the emission factors and their source in one place. |
| `compare.js` | Compares two trips with plain-language insights and the shared fit result (`a.fit`, `b.fit`, `betterFit`). Pace thresholds come from `scoring/constants.js`. |

Known limits are listed in `ARCHITECTURE_REVIEW.md` §4 and designed away in `DATA_MODEL_ROUTES.md` (built in Phase 3) and `SCORING_INTERFACE.md` (built in Phase 4).

## 6. The AI layer (`services/ai/`)

- `llm.js`: one provider-neutral call. `AI_PROVIDER=openai` means any OpenAI-compatible service (OpenAI, Groq, Gemini's compatibility endpoint); `anthropic` is also supported. Errors become clear HTTP errors (503 not set up, 502 provider or rejected key, 504 timeout). The key is never logged or sent to the browser.
- `requirements.js`: "Describe your trip" turns free text into planner form values. **Everything the model returns is checked**: places must exist in the catalog, numbers must be in range, words must be from the allowed lists. Wrong or invented values are dropped.
- `chat.js`: the travel assistant. Plain text only, last 12 turns, places named in the reply become tappable cards.
- `tripContext.js`, `tools.js`, `agent.js`: the trip assistant. The server builds the trip facts from the owner's own trip. Six read-only tools (summary, costs, risks, weather check, options, alternatives) take no trip or user argument: both come from the session. `agent.js` runs the loop: at most 3 tool calls, unknown tools never run, errors go back as short text. `llm.js` converts one neutral message format to the OpenAI and Anthropic tool formats.
- `usage.js`: records every AI call (feature, tokens, time, status, tools; never the text) and summarizes it for admins.
- Rule: **the AI never calculates a cost, never holds facts, and never bypasses validation.** The backend stays authoritative. The planner produces all numbers.
- Limits per hour: visitors 10 chat and 5 describe-trip (per IP); signed-in 60 and 30 (per account). The counters live in server memory.

## 7. Weather and maps

- `weather/`: Open-Meteo. Uses the forecast for the next 16 days and a 3-year typical average beyond that. Cached in memory (30 min forecast, 24 h typical). Failures return an "unavailable" result, not an error.
- `maps/`: map markers come from the database; road routing between stops uses OSRM (public service), cached in memory for 7 days (5 minutes after a failure), up to 10 stops. Straight-line distance is the fallback.

## 7b. Trip readiness, calendar and offline (Phase 13)

- `services/readiness.js` (pure): judges a trip from facts the service gathers (fit and risk, cost, packing list, permits, weather, spending, self-confirmed items). Statuses and thresholds are in `READINESS_RULES`. No score, no AI.
- `services/readiness.service.js`: gathers the facts (weather only within the 16-day window; a failed forecast becomes "not known"), stores the four self-confirmations (`readinessConfirmed`, not part of the plan, no new version).
- `services/calendarExport.js` (pure): builds the RFC 5545 file. `GET /api/trips/:id/calendar.ics` sends it as a download for the owner only.
- `reminders.js` has one more rule ("not ready" within 3 days); `reminders.service.js` works the status out only for trips that leave within 3 days and have not been reminded.
- Client: `TripReadiness.jsx`; `public/sw.js` + `manifest.webmanifest` + `utils/offline.js` + `OfflineBanner.jsx`. The service worker keeps the app shell, built files and a read-only copy of each opened trip (`GET /api/trips/:id` only). **Serve `/sw.js` with `Cache-Control: no-cache`** so updates are picked up, and from the site root so its scope covers the whole app. Saved copies are removed by `resetUserData()` (login, logout, ended session).

## 7c. Admin additions (Phase 15)

- `middleware/requestStats.js` + `services/health/counters.js`: in-memory counts of requests, 5xx, 429 and failed sign-ins (method, path and status only). Reset on restart. `services/adminSystem.service.js` builds `GET /admin/system`.
- `services/duplicates.js` (pure): near-duplicate names per destination; used by the data-quality report. Report only.
- `services/auditExport.js` (pure CSV with a formula guard) and `services/auditRetention.js` + `scripts/pruneAudit.js` (manual, dry run by default, minimum 30 days).
- Client: `pages/admin/AiUsage.jsx`, `components/admin/SystemStatusCard.jsx`, a near-duplicates list in `DataQualityPanel`, and an export button in `AuditLogTable`.

## 8. Data quality labelling

Destinations, attractions and activities carry `dataSource`, `verificationStatus` (`estimated` or `verified`) and `lastVerifiedAt`. A record can be `verified` only with a real source and a date. All current records are `estimated`, and every price shown to users is labelled as an estimate.

## 9. The client (`client/src/`)

React 19, React Router 7, Vite 8, plain CSS with design tokens (no Tailwind), Axios (`/api` base), Leaflet (maps), Recharts (charts), Framer Motion. Dark mode through `data-theme`.

| Folder | Content |
| --- | --- |
| `pages/` | One file per screen (public, traveler, `admin/`). 30 lazy-loaded routes. |
| `components/` | Shared and feature components, including `admin/`. |
| `services/` | One file per API area; all calls go through one Axios instance. |
| `context/`, `hooks/` | Auth, theme; `useServerQuery`, `useResource`. |
| `layouts/`, `routes/` | Page shells, route guards. |
| `data/`, `utils/`, `styles/` | Static content (festivals), helpers, CSS. |

There are no frontend automated tests; `docs/BROWSER_CHECKLIST.md` is the manual check.

## 10. State and scaling

Kept in server memory today: rate-limit counters, weather cache, route cache, test-only email outbox. One server instance is fine. Before running more than one, the rate-limit counters need a shared store (planned for Phase 16). Reminders are generated only when the user opens the app (no scheduler yet).

## 11. Tests

`server`: `npm test` (Node's built-in runner, one file at a time). Files named `*.integration.test.js` need a real test database. The rest run offline. The client has linting and a production build only.

## 12. Design rules to keep

1. The backend decides; the AI and the client only show or suggest.
2. Every estimate is labelled as an estimate.
3. Validate at the edge (Zod), and again in the model.
4. A hidden record never reaches the planner.
5. Secrets only in `server/.env`.
