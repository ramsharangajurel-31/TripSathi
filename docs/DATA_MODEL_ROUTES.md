# TripSathi — Route data model (design, nothing built yet)

Decision record for technical debt **D6**. Status: **design only**. It is built in Phase 3 (data) and used by Phase 4 (optimization). No code or database changes were made in Phase 1.

## 1. The problem today

- A destination stores one road distance and time, **from Kathmandu** (`fromKathmandu`).
- Only 5 direct road pairs (`ROAD_ROUTE_OVERRIDES`) and 5 flights (`FLIGHT_ROUTES`) exist besides that.
- Any other pair is priced as destination → Kathmandu → destination. For Pokhara → Lumbini or Ilam → Janakpur this is far too long and too costly, and the nearest-neighbour ordering cannot work for places far from Kathmandu.
- Cost and time come from flat rates (rupees per km, km per hour), not from real fares.
- The map uses OSRM for road routes, the planner does not, so the map and the cost can disagree.

## 2. Goals

1. Every pair of places in a trip gets a leg with distance, time, cost and mode.
2. Each leg says **where the number came from** and how much to trust it.
3. Real data replaces estimates gradually, with no change to the planner's callers.
4. Nothing estimated is ever shown as verified.

## 3. Proposed collection: `routelegs`

One document per **direction-free pair and mode** (A–B and B–A are the same document; the slugs are stored in alphabetical order, as `FLIGHT_ROUTES` already does).

| Field | Meaning |
| --- | --- |
| `from`, `to` | Destination slugs (alphabetical). A start position from the traveller's location is **not** stored; it is computed (see §5). |
| `mode` | `road`, `flight`, `trek` (walking only), later `ferry` if needed |
| `distanceKm` | Route distance, not straight line |
| `hours` | Typical door-to-door travel time |
| `hoursRange` | `{ min, max }` optional, for roads that vary by season |
| `costPerPerson` | Typical fare in rupees for the mode (bus, or flight fare) |
| `costRange` | `{ min, max }` optional |
| `vehicleOptions[]` | Optional: `{ transport: "tourist-bus" \| "private-car", costPerPerson or costPerVehicle, seats }` so private-car trips can be priced per vehicle |
| `frequency` | Optional: e.g. daily, weather-dependent (flights) |
| `seasonalNotes[]` | Optional: `{ months[], note }` (monsoon landslides, winter closure) |
| `dataSource{name,url}` | Same as the catalog |
| `verificationStatus` | `estimated` or `verified` (same rule: verified needs a real source and a date) |
| `confidence` | `low`, `medium`, `high`. How sure we are, separate from verified |
| `lastVerifiedAt` | Date |
| `status` | `active` or `inactive` (the admin can hide a bad leg) |

Indexes: unique on `from + to + mode`; index on `from` and on `to`.

## 4. How the planner chooses a leg

Resolution order for a pair (A, B) and a chosen transport:

1. A **verified** leg for that mode.
2. An **estimated** leg for that mode (labelled as an estimate).
3. A **road distance from OSRM** between the two places' coordinates, priced with the flat rate. Labelled "computed". Used only when both have coordinates. The result is cached (the cache already exists).
4. A leg **through a hub** (Kathmandu, today's behaviour; later also Pokhara, Bhairahawa, Biratnagar). Labelled "estimated via hub".
5. If nothing works, a straight-line distance times the road factor (1.4), labelled "rough".

Every leg returned to the rest of the system carries `{ source, confidence, verificationStatus }`. The UI already says "estimate"; it will also say how the number was found.

## 5. Compatibility with today's code

- `getRouteLeg(catalog, fromId, toId, transportId)` in `route.js` keeps its name and return fields (`distanceKm`, `hours`, `costPerPerson`, `label`). New fields are added, none removed, so existing tests and callers keep working.
- `fromKathmandu` stays on destinations. At migration it is copied into `routelegs` as one leg per destination (`kathmandu` ↔ slug), `estimated`. Later the destination field can become a read-only convenience.
- `ROAD_ROUTE_OVERRIDES` and `FLIGHT_ROUTES` are loaded into `routelegs` by the seed script and then removed from code.
- A traveller's own start (`geo:lat,lng`) stays computed: nearest listed place plus a straight-line distance times 1.4.
- The catalog loader reads `routelegs` once with the destinations (one extra query) and the planner gets them as a lookup map. No per-leg database call.

## 6. Data we will actually collect (Phase 3)

Not all 4,950 pairs. Priority:

1. Each destination ↔ its nearest hub (Kathmandu, Pokhara, and a few others): about 100 legs.
2. Popular pairs: Kathmandu–Pokhara, Pokhara–Chitwan, Chitwan–Lumbini, Pokhara–Lumbini, Kathmandu–Chitwan, and so on: about 40 legs.
3. The 5 flights and 5 roads already in code.
4. Everything else falls to rules 3–5 above.

Sources to use, in order: transport operator timetables and fares, government road data, OSRM for distances. Everything is entered as `estimated` until a person checks it against a named source on a recorded date. The admin gets a screen to edit legs and mark them verified.

## 7. Open questions for you

- Which transport modes matter for the evaluation: bus, private car, flight only?
- Do you want per-vehicle pricing for private cars (a jeep for 4 people costs the same for 1 or 4)? Today it is per person.
- Is a rough "via hub" answer acceptable for rare pairs, as long as it is labelled?

## 8. What this does not do

- It does not give live fares or live road status. Phase 6 handles weather-based replanning; real-time road closures are out of scope.
- It does not add booking. Fares are estimates for planning.
