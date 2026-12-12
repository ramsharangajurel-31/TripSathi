import { Destination } from "../../models/index.js";
import { HttpError, notFound } from "../../utils/httpError.js";
import { coordinatesFor } from "../weather/coordinates.js";

// Road routes between destinations, from OpenStreetMap data through the public
// OSRM demo server (https://router.project-osrm.org). The demo server is free
// and needs no key, but it has no guarantee and is meant for light use: for a
// busy production site, run your own OSRM or use a paid routing service.
//
// If the routing service does not answer, a leg falls back to a straight line
// and says so (source: "straight"). A route is never a 502.

const OSRM_URL = "https://router.project-osrm.org/route/v1/driving";
const TIMEOUT_MS = 8000;
const TTL_MS = 7 * 24 * 60 * 60_000; // roads change slowly
const FAILED_TTL_MS = 5 * 60_000; // try the service again soon after a failure
const MAX_CACHE_ENTRIES = 500;
export const MAX_STOPS = 10;

// ---------- Cache ----------

const cache = new Map();

export const clearRouteCache = () => cache.clear();

function remember(key, value, ttl) {
  if (cache.size >= MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value);
  cache.set(key, { value, expires: Date.now() + ttl });
}

function recall(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expires <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

// ---------- Straight-line distance ----------

/** Great-circle distance in kilometres between two { latitude, longitude } points. */
export function haversineKm(a, b) {
  const toRad = (degrees) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;

  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const round1 = (value) => Math.round(value * 10) / 10;

// ---------- One leg ----------

async function askOsrm(from, to) {
  const path = `${from.longitude},${from.latitude};${to.longitude},${to.latitude}`;
  const url = new URL(`${OSRM_URL}/${path}`);
  url.searchParams.set("overview", "simplified");
  url.searchParams.set("geometries", "geojson");

  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const route = (await response.json())?.routes?.[0];
  if (!route || !Array.isArray(route.geometry?.coordinates)) throw new Error("no route");

  return {
    distanceKm: round1(route.distance / 1000),
    durationMinutes: Math.round(route.duration / 60),
    // The service gives [longitude, latitude]; the map wants [latitude, longitude].
    geometry: route.geometry.coordinates.map(([longitude, latitude]) => [latitude, longitude]),
    source: "osrm",
  };
}

function straightLeg(from, to) {
  return {
    distanceKm: round1(haversineKm(from, to)),
    durationMinutes: null,
    geometry: [
      [from.latitude, from.longitude],
      [to.latitude, to.longitude],
    ],
    source: "straight",
  };
}

async function getLeg(from, to) {
  const key = `${from.slug}>${to.slug}`;
  const cached = recall(key);
  if (cached) return cached;

  try {
    const leg = await askOsrm(from, to);
    remember(key, leg, TTL_MS);
    return leg;
  } catch {
    const leg = straightLeg(from, to);
    remember(key, leg, FAILED_TTL_MS);
    return leg;
  }
}

// ---------- The public function ----------

/**
 * The route through destinations, in the order given.
 *   { stops: [{ slug, name, latitude, longitude }],
 *     legs: [{ from, to, distanceKm, durationMinutes, geometry, source }] }
 * `durationMinutes` is a driving estimate, or null for a straight-line leg.
 */
export async function getRoute(slugs) {
  const found = await Destination.find({ slug: { $in: slugs }, status: "active" });
  const bySlug = new Map(found.map((destination) => [destination.slug, destination]));

  const stops = slugs.map((slug) => {
    const destination = bySlug.get(slug);
    if (!destination) throw notFound(`Destination "${slug}" not found.`, "DESTINATION_NOT_FOUND");

    const point = coordinatesFor(destination);
    if (!point) {
      throw new HttpError(404, "NO_LOCATION", `"${destination.name}" has no known location yet, so it cannot be shown on a map.`);
    }
    return { slug, name: destination.name, ...point };
  });

  const legs = await Promise.all(
    stops.slice(1).map(async (stop, index) => {
      const from = stops[index];
      const leg = await getLeg(from, stop);
      return { from: from.slug, to: stop.slug, ...leg };
    })
  );

  return { stops, legs };
}
