// Builds route-leg records from data the planner already has, and from
// computed road distances. No database access here, so it can be tested.

const SEED_SOURCE = {
  name: "TripSathi sample estimate",
};

/** The two slugs in alphabetical order, as the model requires. */
export const sortedPair = (a, b) => (a < b ? [a, b] : [b, a]);

const key = (from, to, mode) => `${from}|${to}|${mode}`;

/**
 * Legs for what the planner knows today, so nothing changes in its answers:
 *  - one road leg between Kathmandu and every destination (from `fromKathmandu`)
 *  - the road overrides (pairs that do not go through Kathmandu)
 *  - the flight table
 *
 * destinations: [{ slug, fromKathmandu: { distanceKm } }]
 * roadOverrides: { "a|b": { distanceKm } }   flightRoutes: { "a|b": { fare, hours } }
 */
export function legsFromPlannerData({ destinations, roadOverrides = {}, flightRoutes = {}, hub = "kathmandu" }) {
  const legs = new Map();
  const problems = [];
  const known = new Set(destinations.map((item) => item.slug));

  const add = (leg) => {
    const [from, to] = sortedPair(leg.from, leg.to);
    legs.set(key(from, to, leg.mode), {
      confidence: "low",
      method: "seed-estimate",
      dataSource: SEED_SOURCE,
      verificationStatus: "estimated",
      note: "",
      ...leg,
      from,
      to,
    });
  };

  for (const destination of destinations) {
    if (destination.slug === hub) continue;
    const distanceKm = destination.fromKathmandu?.distanceKm;
    if (typeof distanceKm !== "number") {
      problems.push(`${destination.slug}: no road distance from Kathmandu.`);
      continue;
    }
    add({ from: hub, to: destination.slug, mode: "road", distanceKm, note: "Road distance from Kathmandu (catalog field fromKathmandu)." });
  }

  for (const [pair, value] of Object.entries(roadOverrides)) {
    const [a, b] = pair.split("|");
    if (!known.has(a) || !known.has(b)) {
      problems.push(`Road override ${pair}: a destination is not in the catalog.`);
      continue;
    }
    add({ from: a, to: b, mode: "road", distanceKm: value.distanceKm, note: "Approximate road distance that does not go through Kathmandu." });
  }

  for (const [pair, value] of Object.entries(flightRoutes)) {
    const [a, b] = pair.split("|");
    if (!known.has(a) || !known.has(b)) {
      problems.push(`Flight ${pair}: a destination is not in the catalog.`);
      continue;
    }
    add({ from: a, to: b, mode: "flight", distanceKm: 0, fare: value.fare, hours: value.hours, note: "Sample one-way fare and total hours." });
  }

  return { legs: [...legs.values()], problems };
}

/**
 * A road leg from a real OSRM answer. Straight-line fallbacks are NOT road
 * data and are refused.
 */
export function legFromOsrm(from, to, answer) {
  if (!answer || answer.source !== "osrm") return null;
  if (!(answer.distanceKm > 0)) return null;

  const [a, b] = sortedPair(from, to);
  return {
    from: a,
    to: b,
    mode: "road",
    distanceKm: answer.distanceKm,
    durationMinutes: Number.isFinite(answer.durationMinutes) ? Math.round(answer.durationMinutes) : undefined,
    confidence: "medium",
    method: "osrm",
    dataSource: { name: "OpenStreetMap road network via OSRM (computed)", url: "https://router.project-osrm.org" },
    verificationStatus: "estimated",
    note: "Driving distance computed from map data. Bus times are longer than the driving time shown by the routing service.",
  };
}
