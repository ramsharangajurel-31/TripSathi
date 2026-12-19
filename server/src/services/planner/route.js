// ==========================================================================
// TripSathi planner – route estimates
//
// Estimates the travel legs of a trip (start -> destinations -> start):
// distance, time and cost per person, from sample data (see options.js). It
// is NOT live routing or a real timetable.
//
// A leg is { fromId, toId, segments[], distanceKm, hours, costPerPerson, label }.
// A leg between two places that are not directly linked goes through
// Kathmandu and has two segments. An empty leg (same place, or no known
// route) has no segments.
//
// Where a number comes from (segment.basis):
//   stored-leg       a route leg saved in the database (admin-editable)
//   sample-override  ROAD_ROUTE_OVERRIDES in options.js
//   from-kathmandu  the destination's road distance from Kathmandu
//   sample-flight    FLIGHT_ROUTES in options.js
//   straight-line    straight line times a road factor (a position outside the list)
// A leg that goes through Kathmandu is marked viaHub. Nothing here is
// "verified" unless the stored leg says so.
// ==========================================================================

import {
  ACCESS_RULES,
  FLIGHT_ROUTES,
  MUST_FLY_DESTINATIONS,
  ROAD_ROUTE_OVERRIDES,
  START_LOCATIONS,
  TRANSPORT_OPTIONS,
} from "./options.js";

export const HUB_ID = "kathmandu";

export const MODE_LABELS = Object.freeze({
  "tourist-bus": "Tourist bus",
  "private-car": "Private car",
  flight: "Domestic flight",
});

const pairKey = (a, b) => [a, b].sort().join("|");
const roundToHalf = (value) => Math.round(value * 2) / 2;
const roundToFifty = (value) => Math.round(value / 50) * 50;
const roundToTenth = (value) => Math.round(value * 10) / 10;

/** "30 min", "1 hour", "6.5 hours" */
export function formatTravelTime(hours) {
  if (hours < 1) return `${Math.max(5, Math.round((hours * 60) / 5) * 5)} min`;
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

// ---------- A start that is a position, not a listed place ----------

const GEO_ID = /^geo:(-?\d{1,2}(?:\.\d{1,6})?),(-?\d{1,3}(?:\.\d{1,6})?)$/;

/** { latitude, longitude } for "geo:27.7172,85.3240", otherwise null. */
export function parseGeoId(value) {
  const match = GEO_ID.exec(String(value ?? "").trim().toLowerCase());
  if (!match) return null;
  const point = { latitude: Number(match[1]), longitude: Number(match[2]) };
  return Math.abs(point.latitude) <= 90 && Math.abs(point.longitude) <= 180 ? point : null;
}

/** The text a trip stores for a position (4 decimals is about 11 m). */
export const toGeoId = ({ latitude, longitude }) => `geo:${latitude.toFixed(4)},${longitude.toFixed(4)}`;

/** Is the position inside the box around Nepal? */
export function isInNepal({ latitude, longitude }) {
  const box = ACCESS_RULES.bounds;
  return latitude >= box.south && latitude <= box.north && longitude >= box.west && longitude <= box.east;
}

/** Great-circle distance in km between two { latitude, longitude } points. */
export function straightLineKm(a, b) {
  const rad = (degrees) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** The listed place nearest to a position: { slug, km } (km in a straight line), or null. */
export function nearestPlace(catalog, point) {
  let best = null;
  for (const destination of catalog.destinations ?? []) {
    if (!destination.point) continue;
    const km = straightLineKm(point, destination.point);
    if (!best || km < best.km) best = { slug: destination.slug, km };
  }
  return best;
}

/**
 * Maps the "starting location" text to a place id: a destination slug, or a
 * "geo:" position. Names (and slugs) of listed destinations work when the
 * catalog is given. Anything else is Kathmandu.
 */
export function getStartDestinationId(startingLocation, catalog = null) {
  const raw = String(startingLocation ?? "").trim();
  const geo = parseGeoId(raw);
  if (geo) return toGeoId(geo);

  const text = raw.toLowerCase();
  const found = START_LOCATIONS.find((item) => item.value.toLowerCase() === text);
  if (found) return found.destinationId;

  const listed = catalog?.destinations?.find((item) => item.slug === text || item.name.toLowerCase() === text);
  return listed ? listed.slug : HUB_ID;
}

// Road distance when known, with where it came from. A stored leg wins over
// the built-in estimates.
function getRoadInfo(catalog, fromId, toId) {
  const stored = catalog.getStoredLeg?.(fromId, toId, "road");
  if (stored) {
    return { distanceKm: stored.distanceKm, basis: "stored-leg", verificationStatus: stored.verificationStatus ?? "estimated" };
  }

  const override = ROAD_ROUTE_OVERRIDES[pairKey(fromId, toId)];
  if (override) return { distanceKm: override.distanceKm, basis: "sample-override", verificationStatus: "estimated" };

  const fromKathmandu =
    fromId === HUB_ID
      ? catalog.getDestination(toId)?.fromKathmandu?.distanceKm
      : toId === HUB_ID
        ? catalog.getDestination(fromId)?.fromKathmandu?.distanceKm
        : undefined;
  if (typeof fromKathmandu === "number") {
    return { distanceKm: fromKathmandu, basis: "from-kathmandu", verificationStatus: "estimated" };
  }
  return null;
}

// Flight fare and hours: a stored leg, or the built-in table.
function getFlightInfo(catalog, fromId, toId) {
  const stored = catalog.getStoredLeg?.(fromId, toId, "flight");
  if (stored && typeof stored.fare === "number" && typeof stored.hours === "number") {
    return { fare: stored.fare, hours: stored.hours, basis: "stored-leg", verificationStatus: stored.verificationStatus ?? "estimated" };
  }
  const flight = FLIGHT_ROUTES[pairKey(fromId, toId)];
  return flight ? { fare: flight.fare, hours: flight.hours, basis: "sample-flight", verificationStatus: "estimated" } : null;
}

// One direct segment, or null when the pair has no direct link.
function resolveDirectSegment(catalog, fromId, toId, transportId) {
  const flight = getFlightInfo(catalog, fromId, toId);
  const mustFly = MUST_FLY_DESTINATIONS.includes(fromId) || MUST_FLY_DESTINATIONS.includes(toId);
  const road = getRoadInfo(catalog, fromId, toId);

  if (flight && (transportId === "flight" || mustFly)) {
    return {
      from: fromId,
      to: toId,
      mode: "flight",
      distanceKm: road?.distanceKm ?? 0,
      hours: flight.hours,
      costPerPerson: flight.fare,
      basis: flight.basis,
      verificationStatus: flight.verificationStatus,
    };
  }

  if (road === null || mustFly) return null;

  const mode = transportId === "private-car" ? "private-car" : "tourist-bus";
  const option = TRANSPORT_OPTIONS.find((item) => item.id === mode);

  return {
    from: fromId,
    to: toId,
    mode,
    distanceKm: road.distanceKm,
    hours: roundToHalf(road.distanceKm / option.speedKmh),
    costPerPerson: Math.max(100, roundToFifty(road.distanceKm * option.costPerKm)),
    basis: road.basis,
    verificationStatus: road.verificationStatus,
  };
}

const emptyLeg = (fromId, toId) => ({
  fromId,
  toId,
  segments: [],
  distanceKm: 0,
  hours: 0,
  costPerPerson: 0,
  label: "",
  basis: [],
  viaHub: false,
  verificationStatus: "estimated",
});

// One leg from its segments (distance, time and cost add up).
function assembleLeg(catalog, fromId, toId, segments) {
  const distanceKm = segments.reduce((sum, item) => sum + item.distanceKm, 0);
  const hours = roundToTenth(segments.reduce((sum, item) => sum + item.hours, 0));
  const costPerPerson = segments.reduce((sum, item) => sum + item.costPerPerson, 0);

  const modes = [...new Set(segments.map((item) => MODE_LABELS[item.mode]))];
  const path = [fromId, ...segments.map((item) => item.to)].map((id) => catalog.getPlaceName(id));

  return {
    fromId,
    toId,
    segments,
    distanceKm,
    hours,
    costPerPerson,
    label: `${modes.join(" + ")} ${path.join(" → ")} (about ${formatTravelTime(hours)})`,
    basis: [...new Set(segments.map((item) => item.basis))],
    // Two segments that meet at the hub: the pair has no direct link of its own.
    viaHub: segments.length === 2 && segments[0].to === HUB_ID && segments[1].from === HUB_ID && fromId !== HUB_ID && toId !== HUB_ID,
    verificationStatus: segments.every((item) => item.verificationStatus === "verified") ? "verified" : "estimated",
  };
}

// The road between a position and the listed place nearest to it, estimated
// from the straight line. Null when they are closer than ACCESS_RULES.minKm.
function accessSegment(fromId, toId, km, transportId) {
  if (km < ACCESS_RULES.minKm) return null;

  const mode = transportId === "private-car" ? "private-car" : "tourist-bus"; // no flights for this stretch
  const option = TRANSPORT_OPTIONS.find((item) => item.id === mode);
  const distanceKm = Math.max(1, Math.round(km * ACCESS_RULES.roadFactor));

  return {
    from: fromId,
    to: toId,
    mode,
    distanceKm,
    hours: roundToHalf(distanceKm / option.speedKmh),
    costPerPerson: Math.max(100, roundToFifty(distanceKm * option.costPerKm)),
    basis: "straight-line",
    verificationStatus: "estimated",
  };
}

// A leg that starts or ends at a position: the road to the nearest listed
// place, joined to the normal leg from there.
function getPositionLeg(catalog, fromId, toId, transportId) {
  const fromPoint = parseGeoId(fromId);
  const toPoint = parseGeoId(toId);
  if (fromPoint && toPoint) return emptyLeg(fromId, toId);

  const near = nearestPlace(catalog, fromPoint ?? toPoint);
  if (!near) return emptyLeg(fromId, toId);

  if (fromPoint) {
    const access = accessSegment(fromId, near.slug, near.km, transportId);
    const onward = getRouteLeg(catalog, near.slug, toId, transportId);
    if (near.slug !== toId && onward.segments.length === 0) return emptyLeg(fromId, toId);
    return assembleLeg(catalog, fromId, toId, [...(access ? [access] : []), ...onward.segments]);
  }

  const access = accessSegment(near.slug, toId, near.km, transportId);
  const onward = getRouteLeg(catalog, fromId, near.slug, transportId);
  if (near.slug !== fromId && onward.segments.length === 0) return emptyLeg(fromId, toId);
  return assembleLeg(catalog, fromId, toId, [...onward.segments, ...(access ? [access] : [])]);
}

/** Estimated travel between two places (destination slugs, or a "geo:" position). */
export function getRouteLeg(catalog, fromId, toId, transportId = "tourist-bus") {
  if (fromId === toId) return emptyLeg(fromId, toId);
  if (parseGeoId(fromId) || parseGeoId(toId)) return getPositionLeg(catalog, fromId, toId, transportId);

  const direct = resolveDirectSegment(catalog, fromId, toId, transportId);
  const segments = direct
    ? [direct]
    : [
        resolveDirectSegment(catalog, fromId, HUB_ID, transportId),
        resolveDirectSegment(catalog, HUB_ID, toId, transportId),
      ];

  if (segments.some((segment) => !segment)) return emptyLeg(fromId, toId);

  return assembleLeg(catalog, fromId, toId, segments);
}

/**
 * Orders destinations as a nearest-neighbour route from the start, so a trip
 * visits nearby places together instead of zig-zagging.
 */
export function orderDestinations(catalog, startId, destinationIds, transportId) {
  const remaining = [...destinationIds];
  const ordered = [];
  let current = startId;

  while (remaining.length > 0) {
    let bestIndex = 0;
    let bestDistance = Infinity;

    remaining.forEach((id, index) => {
      const leg = getRouteLeg(catalog, current, id, transportId);
      // No segments means "same place" (distance 0) or an unknown route.
      const distance = leg.segments.length > 0 ? leg.distanceKm : 0;
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });

    current = remaining.splice(bestIndex, 1)[0];
    ordered.push(current);
  }

  return ordered;
}

/**
 * Full route: start -> each destination in order -> back to the start.
 * Returns { legs: [{ kind: "outbound" | "between" | "return", ...leg }],
 *           totalDistanceKm, totalHours, totalCostPerPerson }
 */
export function getTripRoute(catalog, startId, orderedIds, transportId) {
  if (orderedIds.length === 0) {
    return { legs: [], totalDistanceKm: 0, totalHours: 0, totalCostPerPerson: 0 };
  }

  const stops = [startId, ...orderedIds, startId];

  const legs = stops.slice(0, -1).map((fromId, index) => {
    const leg = getRouteLeg(catalog, fromId, stops[index + 1], transportId);
    let kind = "between";
    if (index === 0) kind = "outbound";
    if (index === stops.length - 2) kind = "return";
    return { kind, ...leg };
  });

  return {
    legs,
    totalDistanceKm: legs.reduce((sum, leg) => sum + leg.distanceKm, 0),
    totalHours: roundToTenth(legs.reduce((sum, leg) => sum + leg.hours, 0)),
    totalCostPerPerson: legs.reduce((sum, leg) => sum + leg.costPerPerson, 0),
  };
}