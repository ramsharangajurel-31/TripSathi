import api, { toApiError } from "./api";

// Calls to /api/admin (administrator only; the server checks the role on
// every request). Users, and the catalog: destinations, attractions and
// activities.
//
// The server's records are reshaped here so the admin screens keep the field
// names they always used: a destination's `id` is its slug ("pokhara"), it has
// one `image`, and attractions and activities carry `destinationId` (the slug)
// and `destinationName`. Every record also has `status`: "active" (visible to
// travelers) or "inactive" (hidden).

const PAGE_SIZE = 100; // the server's maximum
const MAX_PAGES = 50; // a safety stop, never reached in practice

/** One readable line for a failed request, naming the field when the server did. */
export function describeError(failure) {
  const error = toApiError(failure);
  return error.firstField && !error.message.startsWith(error.firstField)
    ? `${error.firstField}: ${error.message}`
    : error.message;
}

async function fetchAll(path, params, signal) {
  const items = [];
  let page = 1;
  let totalPages;

  do {
    const response = await api.get(path, { params: { ...params, page, limit: PAGE_SIZE }, signal });
    items.push(...response.data.data);
    totalPages = response.data.meta?.totalPages ?? 1;
    page += 1;
  } while (page <= totalPages && page <= MAX_PAGES);

  return items;
}

// ---------- Overview ----------

/**
 * The numbers for the admin overview: counts, charts and recent activity.
 * Only counts and names: trips themselves are private, even from administrators.
 */
export const fetchOverview = async (signal) => (await api.get("/admin/overview", { signal })).data.data;

// ---------- Users ----------

/**
 * Every account, newest first. The Manage users table searches, filters and
 * sorts in the browser, so it needs the whole list: this reads it page by
 * page. (For a very large user base the table should move to server paging.)
 */
export const fetchAllUsers = (signal) => fetchAll("/admin/users", { sort: "-createdAt" }, signal);

/** One account with its trip and notification counts. */
export const fetchUserRequest = async (id, signal) =>
  (await api.get(`/admin/users/${id}`, { signal })).data.data;

/** "active" or "inactive". Deactivating ends the person's sessions at once. */
export const setUserStatusRequest = async (id, status) =>
  (await api.patch(`/admin/users/${id}/status`, { status })).data.data;

/** Deletes the account with its trips, versions, notifications and sessions. */
export const deleteUserRequest = async (id) => (await api.delete(`/admin/users/${id}`)).data.data;

// ---------- Destinations ----------

export function toAdminDestination(record) {
  return {
    id: record.slug,
    name: record.name,
    province: record.province,
    district: record.district || "",
    municipality: record.municipality || "",
    category: record.category || "",
    tagline: record.tagline,
    description: record.description,
    image: record.images?.[0]?.url || "",
    images: record.images || [],
    interests: record.interests || [],
    bestSeason: record.bestSeason,
    altitudeM: record.altitudeM,
    recommendedDays: record.recommendedDays,
    rating: record.rating ?? 0,
    popular: Boolean(record.popular),
    featured: Boolean(record.featured),
    costPerDay: record.costPerDay,
    fromKathmandu: record.fromKathmandu,
    location: record.location || null,
    verificationStatus: record.verificationStatus || "estimated",
    status: record.status,
    counts: record.counts || { attractions: 0, activities: 0 },
  };
}

// The form edits ONE image address; the server stores a list. The first
// picture is replaced (keeping its alt text and credit) and any others stay.
function toDestinationBody({ image, ...rest }, existing) {
  const others = existing?.images?.slice(1) ?? [];
  const first = { ...(existing?.images?.[0] ?? { alt: rest.name }), url: image };
  const body = { ...rest, images: image ? [first, ...others] : [] };

  // A new destination without a location simply has none. On an edit, null
  // is sent so that clearing the fields removes the stored location.
  if (!existing && !body.location) delete body.location;

  return body;
}

export const fetchAdminDestinations = async (signal) =>
  (await fetchAll("/admin/destinations", { sort: "name" }, signal)).map(toAdminDestination);

export const createDestinationRequest = async (data) =>
  toAdminDestination((await api.post("/admin/destinations", toDestinationBody(data))).data.data);

export const updateDestinationRequest = async (id, data, existing) =>
  toAdminDestination((await api.patch(`/admin/destinations/${id}`, toDestinationBody(data, existing))).data.data);

export const setDestinationStatusRequest = async (id, status) =>
  toAdminDestination((await api.patch(`/admin/destinations/${id}`, { status })).data.data);

/** Sets only the map location (used by the CSV import). location: { type: "Point", coordinates: [lng, lat] } */
export const setDestinationLocationRequest = async (id, location) =>
  toAdminDestination((await api.patch(`/admin/destinations/${id}`, { location })).data.data);

export const setAttractionLocationRequest = async (id, location) =>
  toAdminAttraction((await api.patch(`/admin/attractions/${id}`, { location })).data.data);

/** Deletes the destination with its attractions and activities. */
export const deleteDestinationRequest = async (id) => (await api.delete(`/admin/destinations/${id}`)).data.data;

// ---------- Attractions ----------

export function toAdminAttraction(record) {
  return {
    id: record.id,
    name: record.name,
    destinationId: record.destination?.slug || "",
    destinationName: record.destination?.name || "",
    type: record.type,
    description: record.description || "",
    entryFee: record.entryFee ?? null,
    location: record.location || null,
    verificationStatus: record.verificationStatus || "estimated",
    status: record.status,
  };
}

// The destination is chosen when an attraction is created and cannot be changed.
function toAttractionBody({ destinationId, ...rest }, creating) {
  // On create, no location means none is sent. On an edit, null clears it.
  if (creating && !rest.location) delete rest.location;
  return creating ? { destination: destinationId, ...rest } : rest;
}

export const fetchAdminAttractions = async (signal) =>
  (await fetchAll("/admin/attractions", { sort: "name" }, signal)).map(toAdminAttraction);

export const createAttractionRequest = async (data) =>
  toAdminAttraction((await api.post("/admin/attractions", toAttractionBody(data, true))).data.data);

export const updateAttractionRequest = async (id, data) =>
  toAdminAttraction((await api.patch(`/admin/attractions/${id}`, toAttractionBody(data, false))).data.data);

export const setAttractionStatusRequest = async (id, status) =>
  toAdminAttraction((await api.patch(`/admin/attractions/${id}`, { status })).data.data);

export const deleteAttractionRequest = async (id) => (await api.delete(`/admin/attractions/${id}`)).data.data;

// ---------- Activities ----------

export function toAdminActivity(record) {
  return {
    id: record.id,
    name: record.name,
    destinationId: record.destination?.slug || "",
    destinationName: record.destination?.name || "",
    category: record.category,
    description: record.description || "",
    durationHours: record.durationHours,
    costPerPerson: record.costPerPerson,
    intensity: record.intensity,
    bestTime: record.bestTime,
    status: record.status,
  };
}

function toActivityBody({ destinationId, ...rest }, creating) {
  return creating ? { destination: destinationId, ...rest } : rest;
}

export const fetchAdminActivities = async (signal) =>
  (await fetchAll("/admin/activities", { sort: "name" }, signal)).map(toAdminActivity);

export const createActivityRequest = async (data) =>
  toAdminActivity((await api.post("/admin/activities", toActivityBody(data, true))).data.data);

export const updateActivityRequest = async (id, data) =>
  toAdminActivity((await api.patch(`/admin/activities/${id}`, toActivityBody(data, false))).data.data);

export const setActivityStatusRequest = async (id, status) =>
  toAdminActivity((await api.patch(`/admin/activities/${id}`, { status })).data.data);

export const deleteActivityRequest = async (id) => (await api.delete(`/admin/activities/${id}`)).data.data;

// ---------- Data quality, park fees, route legs and change history ----------

/** Counts of verified and estimated records, and what is missing. */
export const fetchDataQuality = async (signal) => (await api.get("/admin/data-quality", { signal })).data.data;

export const fetchProtectedAreas = (signal) => fetchAll("/admin/protected-areas", {}, signal);

/** changes: any of fees { nepali, saarc, foreigner }, dataSource, verificationStatus, checkedOn, ... */
export const updateProtectedAreaRequest = async (id, changes) =>
  (await api.patch(`/admin/protected-areas/${id}`, changes)).data.data;

export const fetchRouteLegs = (signal) => fetchAll("/admin/route-legs", {}, signal);

export const createRouteLegRequest = async (body) => (await api.post("/admin/route-legs", body)).data.data;

export const updateRouteLegRequest = async (id, changes) =>
  (await api.patch(`/admin/route-legs/${id}`, changes)).data.data;

export const deleteRouteLegRequest = async (id) => (await api.delete(`/admin/route-legs/${id}`)).data.data;

/** One page of the change history, newest first. params: { page, limit, entity, action, q } */
export const fetchAuditLog = async (params, signal) => {
  const response = await api.get("/admin/audit-log", { params, signal });
  return { items: response.data.data, meta: response.data.meta };
};

// ---------- Risk profiles ----------

export const fetchRiskProfiles = (signal) => fetchAll("/admin/risk-profiles", {}, signal);

/** changes: remote, flightDependent, closedMonths[], closedNote, hazards[], permits[], note, dataSource, verificationStatus */
export const updateRiskProfileRequest = async (id, changes) =>
  (await api.patch(`/admin/risk-profiles/${id}`, changes)).data.data;

// ---------- Festivals ----------

export const fetchAdminFestivals = (signal) => fetchAll("/admin/festivals", {}, signal);

/** body: name, usualTiming, blurb, tip, months[1-12], places[], status, occurrences[] (see the server's Festival model) */
export const createFestivalRequest = async (body) => (await api.post("/admin/festivals", body)).data.data;
export const updateFestivalRequest = async (id, changes) => (await api.patch(`/admin/festivals/${id}`, changes)).data.data;

// ---------- Phase 15: AI usage, system card, change history export ----------

/** { days, items: [{ feature, status, calls, inputTokens, outputTokens, avgLatencyMs, fallbacks }], totals, note } */
export const fetchAiUsage = async (days, signal) => (await api.get("/admin/ai-usage", { params: { days }, signal })).data.data;

/** Database state, configuration flags and in-memory counters. */
export const fetchSystemStatus = async (signal) => (await api.get("/admin/system", { signal })).data.data;

/** The change history as a CSV file with the same filters as the list: { blob, fileName, truncated }. */
export async function downloadAuditCsv(params) {
  const response = await api.get("/admin/audit-log/export.csv", { params, responseType: "blob" });
  const match = /filename="([^"]+)"/.exec(response.headers["content-disposition"] || "");
  return { blob: response.data, fileName: match ? match[1] : "tripsathi-change-history.csv", truncated: response.headers["x-export-truncated"] === "true" };
}
