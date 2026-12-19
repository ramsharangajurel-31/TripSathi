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
export const fetchOptimization = async (tripId, signal) =>
  (await api.get(`/trips/${tripId}/optimize`, { signal })).data.data;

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