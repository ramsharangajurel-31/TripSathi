import api from "./api";
import { registerDestinations } from "../data/destinations";

// Reads of the public catalog (/api/destinations, /api/activities).
// The server's records are reshaped here so components keep the same field
// names they always used: `id` is the slug ("pokhara"), `image` is one
// address, and an activity's `destinationId` is the destination's slug.

export function toDestination(record) {
  return {
    id: record.slug,
    name: record.name,
    province: record.province,
    tagline: record.tagline,
    description: record.description,
    image: record.images?.[0]?.url || "",
    district: record.district || "",
    municipality: record.municipality || "",
    category: record.category || "",
    location: record.location?.coordinates
      ? { latitude: record.location.coordinates[1], longitude: record.location.coordinates[0] }
      : null,
    // Where to draw it on a map. Only the detail request has it; lists fall back to `location`.
    point: record.point
      ? { latitude: record.point.latitude, longitude: record.point.longitude }
      : record.location?.coordinates
        ? { latitude: record.location.coordinates[1], longitude: record.location.coordinates[0] }
        : null,
    images: record.images || [],
    verificationStatus: record.verificationStatus || "estimated",
    dataSource: record.dataSource || null,
    // Optional provenance: empty on a sample estimate.
    lastVerifiedAt: record.lastVerifiedAt || null,
    sourceType: record.sourceType || null,
    validUntil: record.validUntil || null,
    confidence: record.confidence || null,
    counts: record.counts || null,
    interests: record.interests || [],
    bestSeason: record.bestSeason,
    altitudeM: record.altitudeM,
    recommendedDays: record.recommendedDays,
    rating: record.rating ?? 0,
    popular: Boolean(record.popular),
    featured: Boolean(record.featured),
    costPerDay: record.costPerDay,
    fromKathmandu: record.fromKathmandu,
  };
}

export function toActivity(record) {
  return {
    id: record.id,
    name: record.name,
    destinationId: record.destination?.slug || "",
    category: record.category,
    description: record.description,
    durationHours: record.durationHours,
    costPerPerson: record.costPerPerson,
    intensity: record.intensity,
    bestTime: record.bestTime,
    localExperience: Boolean(record.localExperience),
  };
}

const PAGE_SIZE = 100; // the server's maximum
const MAX_PAGES = 50; // a safety stop

// The catalog can hold hundreds of records: read it page by page.
async function fetchEveryPage(path, params = {}) {
  const items = [];
  let page = 1;
  let totalPages;

  do {
    const response = await api.get(path, { params: { ...params, page, limit: PAGE_SIZE } });
    items.push(...response.data.data);
    totalPages = response.data.meta?.totalPages ?? 1;
    page += 1;
  } while (page <= totalPages && page <= MAX_PAGES);

  return items;
}

export const fetchDestinations = async () => {
  const list = (await fetchEveryPage("/destinations", { sort: "name" })).map(toDestination);
  registerDestinations(list);
  return list;
};

export function toAttraction(record) {
  return {
    id: record.id,
    name: record.name,
    type: record.type,
    description: record.description || "",
    entryFee: record.entryFee ?? null,
  };
}

/** One page of destinations: { items, total, totalPages }. Filters: q, province, district, category, interest, sort. */
export async function fetchDestinationPage({ page = 1, limit = 12, ...filters }, signal) {
  const params = { page, limit };
  Object.entries(filters).forEach(([key, value]) => {
    if (value) params[key] = value;
  });

  const response = await api.get("/destinations", { params, signal });
  return {
    items: response.data.data.map(toDestination),
    total: response.data.meta?.total ?? 0,
    totalPages: response.data.meta?.totalPages ?? 1,
  };
}

/**
 * Every destination that matches the filters (all pages), for the map.
 * The server returns at most 20 a page, so this reads up to 10 pages.
 */
export async function fetchDestinationsForMap(filters, signal) {
  const items = [];
  let page = 1;
  let totalPages;

  do {
    const result = await fetchDestinationPage({ ...filters, page, limit: 20 }, signal);
    items.push(...result.items);
    totalPages = result.totalPages;
    page += 1;
  } while (page <= totalPages && page <= 10);

  return items;
}

/** One destination with its counts, by slug. */
export const fetchDestinationDetails = async (slug, signal) =>
  toDestination((await api.get(`/destinations/${encodeURIComponent(slug)}`, { signal })).data.data);

/** The attractions of one destination, by name. */
export const fetchAttractionsOf = async (slug, signal) =>
  (await api.get("/attractions", { params: { destination: slug, limit: PAGE_SIZE, sort: "name" }, signal })).data.data.map(
    toAttraction
  );

export const fetchActivities = async () => (await fetchEveryPage("/activities")).map(toActivity);

/** Provinces (with districts) and categories with counts: { total, provinces, categories }. */
export const fetchDestinationFacets = async (signal) => (await api.get("/destinations/facets", { signal })).data.data;

/**
 * Other places close to a destination, nearest first. distanceKm is a
 * straight line, not the road distance.
 */
export const fetchNearbyDestinations = async (id, { limit = 6, maxKm = 150 } = {}, signal) =>
  (await api.get(`/destinations/${encodeURIComponent(id)}/nearby`, { params: { limit, maxKm }, signal })).data.data;