# TripSathi — API reference

Base path `/api`. JSON in, JSON out. Status at v0.17.1: **88 endpoints** (86 under `/api` plus 2 health routes), counted from the route files. If you add a route, add it here.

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
| GET | `/favorites` | — | List favorite destinations |
| PUT | `/favorites/:slug` | — | Add a favorite |
| DELETE | `/favorites/:slug` | — | Remove a favorite |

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
| GET | `/activities` | List activities |
| GET | `/activities/:id` | One activity |
| GET | `/samples` | Sample trips for the home page |

Only `active` records are returned.

## Planning (no account needed)

| Method | Path | Auth | Limit | Purpose |
| --- | --- | --- | --- | --- |
| POST | `/plan/preview` | public | planning | Build a trip from requirements without saving |

## Trips — `/api/trips` (all need sign-in; users see only their own trips)

| Method | Path | Limit | Purpose |
| --- | --- | --- | --- |
| GET | `/` | — | List my trips |
| POST | `/` | tripCreate | Plan and save a trip |
| POST | `/preview` | planning | Same preview, signed in |
| POST | `/compare` | planning | Compare two trips |
| GET | `/:id` | — | One trip |
| PATCH | `/:id` | — | Edit (title, notes, days, activities) |
| PATCH | `/:id/saved` | — | Mark or unmark as saved |
| DELETE | `/:id` | — | Delete |
| GET | `/:id/alternatives` | planning | Swaps and cheaper options |
| GET | `/:id/optimize` | planning | Budget optimizer options |
| POST | `/:id/simulate` | planning | What-if simulation (not saved) |
| POST | `/:id/simulate/save` | tripCreate | Save a what-if result as a new trip |
| POST | `/:id/duplicate` | tripCreate | Copy on new dates |
| POST | `/:id/regenerate` | planning | Re-plan the trip |
| GET / PUT / DELETE | `/:id/checklist` | — | Read, save, reset the packing checklist |
| GET / PUT | `/:id/expenses` | — | Read, save the expense log |
| GET / POST / DELETE | `/:id/share` | — | Read, start, stop the public share link |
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
| GET | `/maps/attractions` | public | Attraction markers |
| GET | `/maps/route` | user | Road route between up to 10 stops |

## AI helpers — `/api/ai`

| Method | Path | Auth | Limit | Purpose |
| --- | --- | --- | --- | --- |
| GET | `/status` | public | — | `{ enabled }`: is an AI key set |
| POST | `/extract` | optional | aiExtract (visitor 5 / user 30 per hour) | Turn a free-text trip description into planner form values |
| POST | `/chat` | optional | aiChat (visitor 10 / user 60 per hour) | Travel assistant reply |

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

Admin screens do bulk hide/show and import in the browser by calling these routes row by row; there is no bulk endpoint yet. Location CSVs are applied by the scripts in `server/scripts/` (`npm run data:locations`). There is no audit log of admin changes yet (planned Phase 15).

## Count

Auth 9 · Users 6 · Destinations 5 · Attractions 2 · Activities 2 · Samples 1 · Plan 1 · Trips 25 · Shared 2 · Notifications 5 · Weather 2 · Maps 3 · AI 3 · Admin 20 · Health 2 = **88**

This matches the total in `PROJECT_AUDIT.md` (88).
