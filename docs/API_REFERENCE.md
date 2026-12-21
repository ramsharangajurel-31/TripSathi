# TripSathi — API reference

Base path `/api`. JSON in, JSON out. Status at v0.17.12: **114 endpoints** (112 under `/api` plus 2 health routes), counted from the route files. If you add a route, add it here.

## Conventions

- Success: `{ "success": true, "data": … }`. Failure: `{ "success": false, "error": { "code", "message", "details?" } }`.
- Sign-in uses httpOnly cookies (`ts_access`, `ts_refresh`). The browser sends them automatically; no token goes in a header.
- **Auth column:** `public` = nobody needs to sign in; `optional` = works for visitors, signed-in users get more; `user` = signed in; `admin` = signed in with the admin role (checked in the database on every request).
- **Limit column:** the named limiter from `authRateLimiters.js` (see `ENVIRONMENT.md`). Every `/api` route also passes the global limiter (300 per 15 minutes per IP). `—` means only the global one.
- Responses that depend on a signed-in user send `Cache-Control: no-store`.
- Lists accept paging (`page`, `limit`) where the route says so.
- `:id` for trips, users, attractions, activities is a MongoDB id. For destinations it is the slug (or id).

## Health (not rate limited)

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/api/health` | public | Server is running |
| GET | `/api/health/ready` | public | Server and database are ready |

## Auth — `/api/auth`

| Method | Path | Auth | Limit | Purpose |
| --- | --- | --- | --- | --- |
| POST | `/register` | public | register | Create account, sign in |
| POST | `/login` | public | login (failed attempts only) | Sign in |
| POST | `/refresh` | cookie | refresh | Rotate refresh token, new access cookie |
| POST | `/logout` | cookie | — | End this session |
| GET | `/me` | user | — | Current user |
| POST | `/forgot-password` | public | mail | Send reset email (same answer whether or not the email exists) |
| POST | `/reset-password` | public | credentials | Set a new password with the emailed token |
| POST | `/verify-email` | public | credentials | Confirm email with the emailed token |
| POST | `/resend-verification` | user | mail | Send the confirmation email again |

## Users — `/api/users` (all need sign-in)

| Method | Path | Limit | Purpose |
| --- | --- | --- | --- |
| GET | `/profile` | — | Read profile |
| PATCH | `/profile` | credentials | Update name, phone, location, image, preferences |
| PATCH | `/password` | credentials | Change password (ends other sessions) |
| GET | `/me/export` | credentials | Download a JSON copy of your own data |
| DELETE | `/me` | credentials | Delete your account and data; body `{ password }` |
| GET | `/favorites` | — | List favorite destinations |
| PUT | `/favorites/:slug` | — | Add a favorite |
| DELETE | `/favorites/:slug` | — | Remove a favorite |
| GET | `/recommendations` | — | Up to 6 suggested destinations: `{ personalized, items: [{ slug, reasons }], hidden }`. Reasons are `interest`, `trip-interest`, `budget`, `intensity`, `favorite` |
| PUT | `/recommendations/hidden/:slug` | — | "Not for me": hide a suggestion (up to 100); repeats change nothing |
| DELETE | `/recommendations/hidden/:slug` | — | Show one hidden place again |
| DELETE | `/recommendations/hidden` | — | Show all hidden places again |

**Shared trips.** `GET /users/shared-trips` lists trips others shared with you (title, dates, owner name, your role). `GET /users/invitations` lists invitations for your confirmed email address (`needsVerification: true` and no items until it is confirmed). `POST /users/invitations/:inviteId/accept` joins (needs a confirmed email); `DELETE /users/invitations/:inviteId` declines.

**Who may do what on a trip.** Owner: everything. Editor: `GET /:id`, `PATCH /:id`, checklist, expenses, readiness (read and change), calendar, members list, comments. Viewer: the same reads and comments, no changes (403 `TRIP_READ_ONLY`). Everything else (delete, share link, versions, alternatives, optimizer, what-if, regenerate, duplicate, saved, members management) is owner-only: members and strangers get the same 404 as for a missing trip. Trip responses carry `role`.

`PATCH /profile` also accepts `aiPersonalization` (true or false, default true): whether the assistant is told the saved preferences. `travelPreferences` replaces the whole saved object, so send every choice you want to keep. The data export includes `hiddenSuggestions`.

**Language.** Send `Accept-Language: ne` to get known error messages and notifications in Nepali. `POST /api/ai/chat` accepts an optional `language` (`"en"` or `"ne"`).

## Catalog (public, read only)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/destinations` | List, with filters and paging |
| GET | `/destinations/search` | Search by text |
| GET | `/destinations/facets` | Provinces (with districts) and categories, with counts |
| GET | `/destinations/:id/nearby` | Nearby destinations |
| GET | `/destinations/:id` | One destination, with its attractions and activities |
| GET | `/attractions` | List attractions |
| GET | `/attractions/:id` | One attraction |
| GET | `/activities` | List activities (`?local=true` for local experiences) |
| GET | `/activities/:id` | One activity |
| GET | `/samples` | Sample trips for the home page |

Only `active` records are returned.

## Planning (no account needed)

| Method | Path | Auth | Limit | Purpose |
| --- | --- | --- | --- | --- |
| POST | `/plan/preview` | public | planning | Build a trip from requirements without saving; the answer includes `feasibility` (risks and permits) |

## Trips — `/api/trips` (all need sign-in; users see their own trips and trips shared with them)

| Method | Path | Limit | Purpose |
| --- | --- | --- | --- |
| GET | `/` | — | List my trips |
| POST | `/` | tripCreate | Plan and save a trip |
| POST | `/preview` | planning | Same preview, signed in |
| POST | `/compare` | planning | Compare two trips; each side has a `fit` result and the answer has `betterFit`. Optional body field `priority` |
| GET | `/:id` | — | One trip |
| PATCH | `/:id` | — | Edit (title, notes, days, activities) |
| PATCH | `/:id/saved` | — | Mark or unmark as saved |
| DELETE | `/:id` | — | Delete |
| GET | `/:id/alternatives` | planning | Swaps and cheaper options; swaps and stays carry `scoreChange` and `classification`. Optional `?priority=` |
| GET | `/:id/weather-plan` | planning | Weather check: `days` (rating good/caution/poor with reasons and weather, or null when there is no forecast), `destinations` (status: forecast, too-far, past, no-location, unavailable), `proposals` (move or swap, with reason and cost change), `notes`, `disclaimer`, `tripVersion`. Forecast days only (next 16 days) |
| POST | `/:id/weather-plan/apply` | planning | Body `{ baseVersion, proposalId }`. Applies one suggestion as a new version. 409 `VERSION_CONFLICT` or `PROPOSAL_STALE` |
| GET | `/:id/feasibility` | planning | Risks, permits and fit for a saved trip: `classification`, `riskClass`, `items` (worst first), `permits`, `betterMonths`, `explanation`, `dataNotes`, `disclaimer`. Optional `?priority=` |
| GET | `/:id/optimize` | planning | Budget optimizer options; each option and `current` carry `classification`, `score`, `explanation`, `dataNotes`. Optional `?priority=balanced\|budget\|comfort\|interests` |
| POST | `/:id/simulate` | planning | What-if simulation (not saved); answer includes `scores: { before, after, scoreChange }`, `risk` and `emissions`. Scenario fields include `departureDate` and `destinationIds` (1 to 4). Optional body field `priority` |
| POST | `/:id/simulate/save` | tripCreate | Save a what-if result as a new trip |
| POST | `/:id/simulate/compare` | planning | Body `{ scenarios: [1 to 4 of { name?, ...scenario fields }], priority? }`. Returns `{ current, rows[] }`; each valid row has total, remaining, fitsBudget, classification, riskClass, riskChange, emissionsKg, reasons, warnings and `scenario` (ready for `/simulate/save`); an invalid row has `errors`. Nothing is saved |
| GET | `/:id/sensitivity` | planning | The saved plan at -30% to +30% of its budget: `rows`, `minimumBudget`, `comfortBudget`, `otherIssues` (the broken rules that are not about the budget: travel time, pace, interests, season, altitude), `note`. Optional `?priority=` |
| POST | `/:id/duplicate` | tripCreate | Copy on new dates |
| POST | `/:id/regenerate` | planning | Re-plan the trip |
| GET | `/:id/readiness` | planning | Trip readiness: `status` (ready, almost, not-ready, over), `summary`, `counts`, `daysAway`, `items` [{ key, label, status ready/todo/attention/info, reason, self?, confirmKey? }], `disclaimer`. No score. Weather is read only within 16 days of leaving |
| PUT | `/:id/readiness` | — | Body `{ confirmed: [transport, stay, documents, insurance] }`. Saves what the traveller says is done (not verified, no new version); returns the new readiness. 400 for an unknown key |
| GET | `/:id/calendar.ics` | planning | The trip as an iCalendar file (`text/calendar`, attachment). Owner only |
| GET / PUT / DELETE | `/:id/checklist` | — | Read, save, reset the packing checklist |
| GET / PUT | `/:id/expenses` | — | Read, save the expense log |
| GET / POST / DELETE | `/:id/share` | — | Read, start, stop the public share link |
| GET | `/:id/sustainability` | planning | Indicative travel emissions of the trip for each way of getting around (`current`, `options`, `tips`, `legs`, `note`). Members can read it |
| GET | `/:id/members` | — | Who is on the trip. Owner also gets member ids and waiting invitations; never email addresses of members |
| POST | `/:id/members/invitations` | tripCreate | Owner invites `{ email, role }` (viewer or editor). Same answer for any address; up to 8 members, 20 waiting invitations |
| DELETE | `/:id/members/invitations/:inviteId` | — | Owner cancels an invitation |
| PATCH | `/:id/members/:userId` | — | Owner changes a role |
| DELETE | `/:id/members/:userId` | — | Owner removes a member |
| DELETE | `/:id/members/me` | — | A member leaves (the owner cannot) |
| GET | `/:id/comments` | — | Newest 100 comments (any member) |
| POST | `/:id/comments` | — | Add a comment `{ text }`, 1 to 500 characters (any member; 200 per trip) |
| DELETE | `/:id/comments/:commentId` | — | Delete your own comment (the owner: any) |
| GET | `/:id/versions` | — | Version history |
| GET | `/:id/versions/:version` | — | One version |
| POST | `/:id/versions/:version/restore` | — | Restore a version (makes a new version) |

## Shared trips — `/api/shared`

| Method | Path | Auth | Limit | Purpose |
| --- | --- | --- | --- | --- |
| GET | `/:token` | public | planning | Read a shared trip (read only) |
| POST | `/:token/copy` | user | tripCreate | Copy a shared trip on new dates |

## Notifications — `/api/notifications` (all need sign-in)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | List (paged; also creates any reminders that are now due) |
| GET | `/unread-count` | Number unread |
| PATCH | `/read-all` | Mark all read |
| PATCH | `/:id/read` | Mark one read |
| DELETE | `/:id` | Delete |

## Weather and maps

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/weather/current` | public | Current weather for the main places |
| GET | `/weather/destinations/:id` | user | Forecast or typical weather for a date range |
| GET | `/maps/places` | public | Destination markers |
| GET | `/festivals` | public | Active festivals with their dated occurrences (`year`, `label`, `scope`, `startDate`, `endDate`, `status`, source, `checkedOn`, `reviewState`). Dates are date-only text (YYYY-MM-DD, Nepal) |
| GET | `/maps/attractions` | public | Attraction markers |
| GET | `/maps/route` | user | Road route between up to 10 stops |

## AI helpers — `/api/ai`

| Method | Path | Auth | Limit | Purpose |
| --- | --- | --- | --- | --- |
| GET | `/status` | public | — | `{ enabled }`: is an AI key set |
| POST | `/extract` | optional | aiExtract (visitor 5 / user 30 per hour) | Turn a free-text trip description into planner form values |
| POST | `/chat` | optional | aiChat (visitor 10 / user 60 per hour) | Travel assistant reply. With `tripId` (sign-in required, 401 otherwise; 404 for a trip that is not yours) it answers about that trip using read-only tools and returns `tripAware`, `toolsUsed` |

Visitors who run out receive `429` with a message that suggests signing in.

## Admin — `/api/admin` (admin only)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/overview` | Dashboard numbers and charts |
| GET | `/users` | List users |
| GET | `/users/:id` | One user |
| PATCH | `/users/:id/status` | Activate or deactivate |
| DELETE | `/users/:id` | Delete a user |
| GET, POST | `/destinations` | List, create |
| GET, PATCH, DELETE | `/destinations/:id` | Read, edit, delete (`:id` = slug or id) |
| GET, POST | `/attractions` | List, create |
| GET, PATCH, DELETE | `/attractions/:id` | Read, edit, delete |
| GET, POST | `/activities` | List, create |
| GET, PATCH, DELETE | `/activities/:id` | Read, edit, delete |
| GET | `/ai-usage` | AI usage summary: `?days=1..90` (default 30). Calls, tokens, average time per feature; `errors` (failed calls grouped by feature and error code, with count and last time); cost only if prices are set in `.env`. No text is stored |
| GET, POST | `/festivals` | List (filters in `adminFestivalsQuery`), create a festival with its occurrences. No delete: set a festival to inactive to hide it |
| GET, PATCH | `/festivals/:id` | Read, edit (`:id` = slug or id). An occurrence is checked by `utils/festivalRules.js`; an approved one needs the day it was approved (not in the future) |
| GET | `/data-quality` | Verified and estimated counts per collection, missing coordinates and road legs |
| GET | `/system` | Database state, uptime, whether email and the AI assistant are configured, and in-memory counters (requests, 5xx, 429, failed sign-ins) since the server started. No secrets |
| GET | `/audit-log/export.csv` | The change history as CSV (same filters as the list, no paging; newest 10,000 lines; header `X-Export-Truncated: true` when cut) |
| GET | `/audit-log` | Change history (filters: `entity`, `action`, `entityId`, `actor`, `q`), newest first |
| GET | `/protected-areas`, `/protected-areas/:id` | Park entry fees (filters: `status`, `verification`, `q`) |
| PATCH | `/protected-areas/:id` | Correct fees or mark verified (needs a source name) |
| GET | `/risk-profiles`, `/risk-profiles/:id` | Risk profiles (filters: `status`, `verification`, `q`) |
| PATCH | `/risk-profiles/:id` | Edit hazards, closed months, permits; mark verified (needs a source name) |
| GET, POST | `/route-legs` | List (filters: `mode`, `status`, `verification`, `method`, `q`), create (stored in alphabetical order, method `manual`) |
| GET, PATCH, DELETE | `/route-legs/:id` | Read, edit (the pair and mode never change), delete |

Admin screens do bulk hide/show and import in the browser by calling these routes row by row; there is no bulk endpoint yet. Location CSVs are applied by the scripts in `server/scripts/` (`npm run data:locations`). Every admin change to a user, destination, attraction, activity, park fee or route leg is written to the audit log (`GET /audit-log`). Passwords, tokens and internal fields are never recorded.

## Count

Auth 9 · Users 8 · Destinations 5 · Attractions 2 · Activities 2 · Samples 1 · Plan 1 · Trips 33 · Shared 2 · Notifications 5 · Weather 2 · Maps 3 · AI 3 · Admin 36 · Health 2 = **114**

`PROJECT_AUDIT.md` counted 88 at v0.17.0; Phase 3 added 10 admin endpoints and Phase 5 added 3 admin endpoints and 1 trip endpoint (`/feasibility`); Phase 6 added 2 trip endpoints (`/weather-plan`, `/weather-plan/apply`); Phase 7 added 1 admin endpoint (`/ai-usage`); Phase 12 added 2 trip endpoints (`/simulate/compare`, `/sensitivity`).
