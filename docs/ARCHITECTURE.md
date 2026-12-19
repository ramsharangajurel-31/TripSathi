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
| `route.js` | Orders destinations (nearest-neighbour) and prices each leg. Roads are known **only from Kathmandu**, plus the 5 overrides and 5 flights. Any other pair is priced as destination → Kathmandu → destination. |
| `generator.js` | `validateRequirements` then `generateTrip`: picks activities per day and slot for the chosen interests, intensity and pace, and trims costly ones to fit the budget. |
| `costs.js` | One function, `getTripCosts`, that every other part uses for totals (transport, stay, food, activities, miscellaneous). |
| `optimizer.js` | Over-budget helper: proposes cheaper variants as scenarios. |
| `alternatives.js` | Activity swaps, cheaper destinations, accommodation options. |
| `whatIf.js` | Simulates a change (days, travelers, budget level, transport, intensity …) and returns before, after and the difference. |
| `compare.js` | Compares two trips with plain-language insights. |

Known limits are listed in `ARCHITECTURE_REVIEW.md` §4 and designed away in `DATA_MODEL_ROUTES.md` and `SCORING_INTERFACE.md`.

## 6. The AI layer (`services/ai/`)

- `llm.js`: one provider-neutral call. `AI_PROVIDER=openai` means any OpenAI-compatible service (OpenAI, Groq, Gemini's compatibility endpoint); `anthropic` is also supported. Errors become clear HTTP errors (503 not set up, 502 provider or rejected key, 504 timeout). The key is never logged or sent to the browser.
- `requirements.js`: "Describe your trip" turns free text into planner form values. **Everything the model returns is checked**: places must exist in the catalog, numbers must be in range, words must be from the allowed lists. Wrong or invented values are dropped.
- `chat.js`: the travel assistant. Plain text only, last 12 turns, places named in the reply become tappable cards.
- Rule: **the AI never calculates a cost, never holds facts, and never bypasses validation.** The backend stays authoritative. The planner produces all numbers.
- Limits per hour: visitors 10 chat and 5 describe-trip (per IP); signed-in 60 and 30 (per account). The counters live in server memory.

## 7. Weather and maps

- `weather/`: Open-Meteo. Uses the forecast for the next 16 days and a 3-year typical average beyond that. Cached in memory (30 min forecast, 24 h typical). Failures return an "unavailable" result, not an error.
- `maps/`: map markers come from the database; road routing between stops uses OSRM (public service), cached in memory for 7 days (5 minutes after a failure), up to 10 stops. Straight-line distance is the fallback.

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
