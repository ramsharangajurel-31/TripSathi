# TripSathi — Database

MongoDB Atlas, Mongoose 9. Eight collections. Defined in `server/src/models/`. Indexes are created by Mongoose; `npm run db:indexes` syncs them and `npm run db:verify` checks the constraints.

## 1. Relationships

```mermaid
erDiagram
    USER ||--o{ TRIP : owns
    USER ||--o{ REFRESH_TOKEN : "has sessions"
    USER ||--o{ NOTIFICATION : receives
    TRIP ||--o{ TRIP_VERSION : "has history"
    TRIP ||--o{ NOTIFICATION : "may relate to"
    DESTINATION ||--o{ ATTRACTION : contains
    DESTINATION ||--o{ ACTIVITY : offers
    TRIP }o..o{ DESTINATION : "refers by slug"
    USER }o..o{ DESTINATION : "favorites by slug"
```

Solid lines are real `ObjectId` references. Dotted lines are references **by slug text** (no database join): a trip stores `destinationIds` as slugs, a user stores `favoriteDestinations` as slugs.

## 2. Collections

### users
| Field | Notes |
| --- | --- |
| `fullName`, `email` (unique, lower-case), `phone` (10-digit Nepali mobile, normalised) | required |
| `passwordHash` | bcrypt hash only; `select: false` |
| `role` (`user`/`admin`), `status` (`active`/`inactive`) | |
| `location`, `profileImage` | optional |
| `travelPreferences` | interests, budget category, accommodation, transport, intensity, pace |
| `favoriteDestinations` | slugs; `select: false` |
| `emailVerifiedAt`, `emailVerification{tokenHash, expiresAt, sentAt}`, `passwordReset{…}` | hashes only; `select: false` |
| `lastLoginAt`, `passwordChangedAt`, `tokenVersion` | `tokenVersion` rises to end all sessions |

Indexes: `email` unique; `role+status`; `createdAt`; sparse on both token hashes.

### refreshtokens
`user`, `tokenHash` (SHA-256, unique), `familyId`, `expiresAt`, `revokedAt`, `revokedReason` (`rotated`/`logout`/`password`/`reuse`), `userAgent`.
A TTL index on `expiresAt` makes MongoDB delete expired rows by itself.

### destinations
Identity: `name`, `slug` (unique, immutable), `tagline`, `description`.
Place: `province` (7 provinces), `district`, `municipality`, `category`, `region`, `location` (GeoJSON point, optional), `altitudeM`, `images`.
Planning: `interests[]`, `bestSeason`, `recommendedDays`, `rating`, `popular`, `featured`.
Money and access: `costPerDay{budget|standard|premium → {stay, food, localTransport}}`, `fromKathmandu{distanceKm, hours, mode}`.
Quality: `dataSource{name,url}`, `verificationStatus`, `lastVerifiedAt`. Visibility: `status`.
Indexes: `slug` unique; status+popular; status+featured; province(+district); category; interests; `2dsphere` on location; weighted text index on name, tagline, description.

### attractions
`destination` (ref), `name`, `type`, `description`, `location`, `entryFee` (or `null`), `visitDurationHours`, `openingHours[{day, opens, closes}]`, `images`, quality fields, `status`, `nameKey` (a normalised name used to block duplicates).
Indexes: `destination+nameKey` unique; `destination+type`; `2dsphere`; text.

### activities
`destination` (ref), `name`, `description`, `category` (one of the 10 interests), `durationHours`, `costPerPerson`, `intensity`, `bestTime` (morning/afternoon/evening), `seasonalAvailability[1–12]`, `restrictions[]`, quality fields, `status`, `nameKey`.
Indexes: `destination+nameKey` unique; `destination+category+intensity`; `costPerPerson`; text.

### trips
`user` (immutable), `title`, `destinationIds[]` (1–4 slugs), `startingLocation` (a name or `geo:lat,lng`), `departureDate`, `returnDate` (text `YYYY-MM-DD`), `travelers{adults, children}`, `budget{total, category}`, `interests[]`, `preferences`, `description`, `notes`, `days[]` (each day has three slots holding activity items with cost), `warnings[]`, `generationMetadata`, `origin` (`planner`/`what-if`), `saved`, `version`, `editedAt`.
Hidden by default (`select: false`): `checklist[]`, `expenses[]`, `remindersSent[]`, `readinessConfirmed[]` (keys the traveller ticked in the readiness check; not verified), `shareToken` (unique, partial), `sharedAt`.
Validation on save: the number of days must match the dates; day numbers run 1, 2, 3 …; each day's destination must be one of the trip's; day and item ids are unique.
Indexes: `user+createdAt`; `user+saved+createdAt`; `user+departureDate`; `shareToken` unique (partial).

Phase 3 additions: `preferences.nationality` (`nepali` default, `saarc`, `foreigner`) and `parkFees[]`, a snapshot taken when the trip is generated (area name, `fees{nepali,saarc,foreigner}`, `childFreeBelowAge`, linked `destinations`, `verificationStatus`, `checkedOn`, `sourceName`). The cost is worked out when the trip is read, once per area per adult for the traveller's nationality; children under the free age pay nothing. Trips saved before Phase 3 have no snapshot and count 0 until regenerated.

### protectedareas
`name`, `slug` (immutable), `category`, `fees{nepali, saarc, foreigner}` (whole NPR per person), `unit`, `childFreeBelowAge` (default 10), `vatNote`, `sourceNote`, `checkedOn`, `destinations[]` (destination slugs), `status`, quality fields. Loaded from `server/data/seed/protected-area-fees.csv` by `npm run seed:parks`. All rows start as `estimated`.
Indexes: `slug` unique; `status+destinations`.

### routelegs
`from`, `to` (destination slugs, always in alphabetical order), `mode` (`road`/`flight`), `distanceKm`, `hours`, `fare`, `durationMinutes`, `confidence`, `method` (`seed-estimate`/`osrm`/`manual`), `note`, `status`, quality fields. A flight needs a fare and hours. Loaded by `npm run seed:routes`; `npm run routes:compute` can add map-based distances.
Indexes: `from+to+mode` unique.

### riskprofiles
`destination` (slug, immutable, unique), `remote`, `flightDependent`, `closedMonths[1-12]` and `closedNote`, `hazards[{type, months[], severity, note}]` (types: monsoon-road, snow-cold, flight-weather, landslide, other; severity moderate/high/severe), `permits[{name, restricted, note}]`, `note`, `status`, quality fields. Loaded by `npm run seed:risk` from `data/seed/risk-profiles.json` (32 draft profiles: every destination at 2,500 m or above, and the places usually reached by air). **All are drafts written from general knowledge and stored as `estimated`; they need review.** Permit fees are deliberately not stored.
Indexes: `destination` unique; `status`.

### aiusages
`user` (absent for visitors), `feature` (`chat`, `trip-chat`, `extract`), `provider`, `model`, `inputTokens`, `outputTokens`, `modelCalls`, `latencyMs`, `status` (`ok`/`error`), `errorCode`, `toolsUsed[]`, `fallback`, `createdAt`. **No question or answer text.** TTL index: deleted after 90 days. Indexes: `createdAt` (TTL); `feature+createdAt`.

### auditlogs
`actor`, `actorName`, `actorEmail`, `action` (`create`/`update`/`delete`/`status`/`verify`), `entity` (also `audit-log`, for a clean-up), `entityId`, `label`, `changes[{field, from, to}]` (long values cut to 280 characters, at most 30 changes), `note`. Written by the admin controllers; a failure to write never blocks the change itself.

### tripversions
`trip`, `user`, `version` (1, 2, 3 …), `reason` (`created`/`edited`/`regenerated`/`restored`), `snapshot` (title, dates, travelers, budget, notes, days).
Indexes: `trip+version` unique (descending); `user`.

### notifications
`user` (immutable), `type` (`trip`/`budget`/`tip`/`system`/`reminder`), `title`, `message`, `trip` (optional), `isRead`, `readAt`, `dedupeKey` (stops the same reminder being created twice).
Indexes: `user+createdAt`; `user+isRead+createdAt`; `user+dedupeKey` unique (partial); `trip`.

### festivals
`slug` (unique, clean), `name`, `usualTiming` (text), `months` (1 to 12, no repeats), `blurb`, `places` (destination slugs), `status` (active/inactive), and `occurrences[]`: `year`, `label`, `scope`, `startDate`, `endDate` (date-only text, `YYYY-MM-DD`), `status` (official, calculated, approximate, unconfirmed), `sourceName`, `sourceUrl`, `checkedOn`, `reviewState` (pending/approved), `reviewedOn`, `note`.
Rules (`utils/festivalRules.js`): an official or calculated date needs a named source and a check date; an unconfirmed festival has no dates; the end is not before the start and the stretch is at most a month; check and approval dates are not in the future (Nepal's today). Seed: `server/data/seed/festivals.json`, loaded by `npm run seed:festivals`. Dates in the seed are all `pending` until an administrator approves them.

## 3. Shared rules

- Money is stored as whole rupees (validated).
- A response never contains `passwordHash`, token hashes or `__v`; the model's JSON transform renames `_id` to `id`.
- The same `addDataQuality` rule is used by destinations, attractions, activities, park fees, risk profiles and route legs: `verified` needs a real source name and a date that is not in the future. It also adds optional provenance fields, all empty by default: `sourceType` (official, provider-confirmed, market-estimate, dynamic), `confidence` (low, medium, high), `validFrom`, `validUntil`, `reviewedBy`, `reviewedAt`. An `official` or `provider-confirmed` record needs a real source name and a check date; `validUntil` is not before `validFrom`; `reviewedAt` is not in the future.
- The catalog sizes today: 100 destinations, 302 attractions, 40 seed activities for 10 destinations plus activities derived for others. All are `estimated`. 30 destinations and 198 attractions have no coordinates yet (`server/data/seed/missing-locations-*.csv`).

## 4. Known gaps (planned)

| Gap | Planned in |
| --- | --- |
| Events, closures and risk data have no collection | Phase 5 |
| Audit log: kept forever by default; export on the admin page; manual `npm run audit:prune` (see docs/ADMIN_GUIDE.md) | Done v0.17.11 |
| No AI usage or cost records | Phase 7 |
| Trip dates are text, not Date values (works, but sorting relies on the format) | review in Phase 16 |
