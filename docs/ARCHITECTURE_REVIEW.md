# TripSathi — Architecture Review (Phase 0)

Audit version: v0.17.0 · Date: 2026-12-19

This describes the architecture as it exists, then lists strengths and weaknesses. The full target architecture (diagrams, ER diagram, deployment) belongs to Phase 1 and is not written here.

## 1. Overview

```
Browser (React 19, Vite 8)
   |  Axios, baseURL /api, httpOnly cookies
   v
Express 5 API (Node 22)
   |  routes -> validators (Zod) -> controllers -> services -> models
   v
MongoDB Atlas (Mongoose 9)

Outbound from the API:  AI provider (OpenAI-compatible or Claude)
                        OSRM demo server (road routes)
                        Open-Meteo (weather)
Outbound from browser:  OpenStreetMap tiles
```

One server process, one database, no queues, no background workers. This is appropriate for the current size.

## 2. Backend

| Layer | Contents |
| --- | --- |
| `config/` | `env.js`: every setting validated with Zod at start-up; the process refuses to start with bad configuration |
| `routes/` | 15 files, one per feature, assembled in `routes/index.js` |
| `validators/` | 10 files; every route validates body, query and params with strict schemas (unknown fields are rejected) |
| `controllers/` | 12 thin handlers |
| `services/` | 48 files: planner, trips, auth, AI, maps, weather, notifications, admin |
| `models/` | 8 Mongoose models with indexes and model-level rules |
| `middleware/` | auth, validation, rate limiters, error handler, request logger, no-store |
| `utils/` | HTTP errors, response helpers, cookies, logger, tokens |

Response shape is consistent (`{ success, data }` or `{ success: false, error }`). Errors go through one handler. There is no separate repository layer; services call models directly. That is acceptable at this size and does not need to change.

### Planner (`services/planner/`, 2,480 lines)

| File | Role |
| --- | --- |
| `generator.js` | Validates requirements, allocates days across destinations, picks activities per time slot, trims to budget |
| `costs.js` | Cost model: category rounding, children at half price, 5% miscellaneous buffer |
| `route.js` | Travel legs from sample data (see 4.1) |
| `whatIf.js` | Re-prices or re-plans a saved trip without changing it |
| `optimizer.js` | Tries 36 combinations of stay, transport and pace through the what-if engine |
| `alternatives.js`, `compare.js` | Rule-based suggestions and plain-language comparison |
| `options.js` | All planner constants (limits, stays, transport, flights, road overrides) |
| `catalogLoader.js` | Reads active destinations and activities from MongoDB into an in-memory catalog |

The planner is deterministic and pure once the catalog is loaded, which is why it is so well tested.

### AI (`services/ai/`)

`llm.js` sends one request to either an OpenAI-compatible endpoint or Claude. `requirements.js` turns free text into a validated form (invented places and out-of-range values are removed by the server). `chat.js` answers questions using a one-line summary of every destination. The model never touches the database and has no tools.

## 3. Database

| Collection | Notes |
| --- | --- |
| users | Unique email; hashed password; reset and verification token hashes (sparse indexes); `tokenVersion` for revoking access tokens |
| refreshtokens | Token hash, family id for replay detection, TTL index on `expiresAt` |
| destinations | Unique slug; indexes on status, province, district, category, interests; `2dsphere` on location; text index |
| attractions | Unique (destination, name key); `2dsphere`; type index |
| activities | Unique (destination, name key); category and cost indexes |
| trips | Owner-first indexes; unique partial index on share token |
| tripversions | Unique (trip, version); snapshots, pruned to the newest versions |
| notifications | Per-user indexes; unique dedupe key so one alert exists per trip |

Relations are by ObjectId. Deleting a destination removes its attractions and activities; deleting a user removes their trips, versions, notifications and sessions (all tested). Seven code locations use database sessions or transactions.

Data-quality fields (`dataSource`, `verificationStatus`, `lastVerifiedAt`) are shared by the three catalog models, with a rule that a "verified" record needs a date and a real source.

## 4. Weaknesses

### 4.1 Route and cost data model (highest impact)

- Destinations carry one road distance, from Kathmandu. Only 5 direct road pairs and 5 flight routes exist in `options.js`.
- Every other pair is priced as destination → Kathmandu → destination.
- Travel cost and time come from fixed per-kilometre rates and speeds.
- For multi-destination trips this inflates distance, time and cost, and makes the nearest-neighbour ordering meaningless for places that are not near Kathmandu.
- The OSRM road routing used on the map is not used by the planner at all, so the map and the cost can disagree.

### 4.2 No objective function

Selection is a sort and a trim. There is no scoring, weighting, normalization, or distinction between feasible, less-suitable and infeasible plans. Phase 4 cannot be built on top of this without a new scoring layer.

### 4.3 Catalog loaded on every call

`loadCatalog()` reads all active destinations and activities from MongoDB on each plan, preview, chat and extraction request. It has not been measured, but it is the first thing to cache or index if latency matters.

### 4.4 State kept in server memory

- Rate-limit counters (reset on restart, not shared between instances).
- Test-only email outbox.

Fine for one instance; both need a shared store before running more than one server.

### 4.5 Reminders run only on request

`sendDueReminders` is called from the notifications controller. No scheduler exists, so reminders depend on the user opening the app.

### 4.6 AI layer limits

Single request/response, no conversation memory on the server, no trip context, no tool calling, no usage or cost records, no provider fallback.

### 4.7 Front end

- 264 files, no tests, no TypeScript or prop validation.
- Two data-fetching hooks (`useResource`, `useServerQuery`).
- 30 lazy-loaded routes and one app-level error boundary are good. The chart library is the largest chunk (333 kB, loaded only by the pages that draw charts).
- No i18n layer, no service worker or manifest.

### 4.8 Documentation

Root and client READMEs only.

## 5. Strengths to keep

- Strict validation and one error handler.
- Tests that assert verified numbers rather than just status codes.
- Honest labelling of estimates throughout the UI and API.
- Defensive account security (see SECURITY_AUDIT.md).
- Provider-neutral AI call with output sanitizing.
- Admin changes reach the planner immediately because the catalog is read from the database.

## 6. Recommendation for Phase 1

Keep the stack and the layered structure. Do not add microservices or a repository layer. Focus Phase 1 on: documenting the architecture; introducing a route-data model that works for all 100 destinations; introducing a scoring module that the optimizer, alternatives and what-if can share; and adding a small audit-log service and a shared rate-limit store behind interfaces.
