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
Hidden by default (`select: false`): `checklist[]`, `expenses[]`, `remindersSent[]`, `shareToken` (unique, partial), `sharedAt`.
Validation on save: the number of days must match the dates; day numbers run 1, 2, 3 …; each day's destination must be one of the trip's; day and item ids are unique.
Indexes: `user+createdAt`; `user+saved+createdAt`; `user+departureDate`; `shareToken` unique (partial).

### tripversions
`trip`, `user`, `version` (1, 2, 3 …), `reason` (`created`/`edited`/`regenerated`/`restored`), `snapshot` (title, dates, travelers, budget, notes, days).
Indexes: `trip+version` unique (descending); `user`.

### notifications
`user` (immutable), `type` (`trip`/`budget`/`tip`/`system`/`reminder`), `title`, `message`, `trip` (optional), `isRead`, `readAt`, `dedupeKey` (stops the same reminder being created twice).
Indexes: `user+createdAt`; `user+isRead+createdAt`; `user+dedupeKey` unique (partial); `trip`.

## 3. Shared rules

- Money is stored as whole rupees (validated).
- A response never contains `passwordHash`, token hashes or `__v`; the model's JSON transform renames `_id` to `id`.
- The same `addDataQuality` rule is used by destinations, attractions and activities: `verified` needs a real source name and a date that is not in the future.
- The catalog sizes today: 100 destinations, 302 attractions, 40 seed activities for 10 destinations plus activities derived for others. All are `estimated`. 30 destinations and 198 attractions have no coordinates yet (`server/data/seed/missing-locations-*.csv`).

## 4. Known gaps (planned)

| Gap | Planned in |
| --- | --- |
| No collection for route legs between places (only `fromKathmandu`) | Phase 3, see `DATA_MODEL_ROUTES.md` |
| No collection for protected-area fees, events, closures or risk data | Phase 3 and 5 |
| No audit log of admin changes | Phase 15 |
| No AI usage or cost records | Phase 7 |
| Trip dates are text, not Date values (works, but sorting relies on the format) | review in Phase 16 |
