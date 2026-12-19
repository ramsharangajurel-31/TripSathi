import api from "./api";

// Server-side planning calls for one trip. These write nothing (except
// restoreVersionRequest), so the screens can call them as often as they need.

/** What-if: plans the scenario WITHOUT saving it. */
export const simulateRequest = async (tripId, scenario, signal) =>
  (await api.post(`/trips/${tripId}/simulate`, scenario, { signal })).data.data;

/** Cheaper swaps, more activities, similar destinations, cheaper stays, attractions. */
export const fetchAlternatives = async (tripId, signal) =>
  (await api.get(`/trips/${tripId}/alternatives`, { signal })).data.data;

/** The best stay, transport and pace for the trip's budget (rule-based, saves nothing). */
export const fetchOptimization = async (tripId, priority, signal) =>
  (await api.get(`/trips/${tripId}/optimize`, { params: priority ? { priority } : {}, signal })).data.data;

/** Risks, permits and fit for a saved trip (season, altitude, closures, hazards). Reads only. */
export const fetchFeasibility = async (tripId, signal) =>
  (await api.get(`/trips/${tripId}/feasibility`, { signal })).data.data;

/** Compares two of the user's trips. */
export const compareRequest = async (idA, idB, signal) =>
  (await api.post("/trips/compare", { a: idA, b: idB }, { signal })).data.data;

/** { items: [{ version, reason, createdAt, current, title, costs, ... }], meta } */
export async function fetchVersions(tripId, signal) {
  const response = await api.get(`/trips/${tripId}/versions`, { signal });
  return { items: response.data.data, meta: response.data.meta || {} };
}

/** Puts an old version back as a NEW version. `baseVersion` is the current one. */
export const restoreVersionRequest = async (tripId, version, baseVersion) =>
  (await api.post(`/trips/${tripId}/versions/${version}/restore`, { baseVersion })).data.data;

/** Day-by-day weather ratings and suggested changes for a saved trip. Reads only. */
export const fetchWeatherPlan = async (tripId, signal) =>
  (await api.get(`/trips/${tripId}/weather-plan`, { signal })).data.data;

/** Applies one suggestion as a new version. `baseVersion` is the trip's current version. */
export const applyWeatherProposalRequest = async (tripId, baseVersion, proposalId) =>
  (await api.post(`/trips/${tripId}/weather-plan/apply`, { baseVersion, proposalId })).data.data;

/** Up to 4 scenarios side by side: { current, rows[], disclaimer }. Nothing is saved. */
export const simulateBoardRequest = async (tripId, scenarios) =>
  (await api.post(`/trips/${tripId}/simulate/compare`, { scenarios }, { timeout: 60000 })).data.data;

/** The saved plan at other budgets. Reads only. */
export const fetchSensitivity = async (tripId, signal) =>
  (await api.get(`/trips/${tripId}/sensitivity`, { signal })).data.data;

// ---------- Trip readiness and calendar (Phase 13) ----------

/** { status, summary, counts, daysAway, items: [{ key, label, status, reason, self? }], disclaimer } */
export const fetchReadiness = async (tripId, signal) =>
  (await api.get(`/trips/${encodeURIComponent(tripId)}/readiness`, { signal })).data.data;

/** Saves which self-declared items are ticked; returns the new readiness. */
export const saveReadinessRequest = async (tripId, confirmed) =>
  (await api.put(`/trips/${encodeURIComponent(tripId)}/readiness`, { confirmed })).data.data;

/** The trip as an .ics file: { blob, fileName }. */
export async function downloadCalendarFile(tripId) {
  const response = await api.get(`/trips/${encodeURIComponent(tripId)}/calendar.ics`, { responseType: "blob" });
  const match = /filename="([^"]+)"/.exec(response.headers["content-disposition"] || "");
  return { blob: response.data, fileName: match ? match[1] : "tripsathi-trip.ics" };
}
