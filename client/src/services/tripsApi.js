import { noteOfflineCopy } from "../utils/offline";
import api from "./api";

// Calls to /api/trips. The server decides everything that matters (costs,
// status, ownership); these functions only send and receive.

const PAGE = 100; // the server's largest page

/** All of the user's trips as summaries (no itinerary days), newest first. */
export async function fetchTrips() {
  const trips = [];
  let page = 1;
  let totalPages;

  do {
    const response = await api.get("/trips", { params: { page, limit: PAGE } });
    trips.push(...response.data.data);
    totalPages = response.data.meta?.totalPages ?? 1;
    page += 1;
  } while (page <= totalPages);

  return trips;
}

export async function fetchTrip(id) {
  const response = await api.get(`/trips/${id}`);
  noteOfflineCopy(response.headers); // a saved copy is labelled as one
  return response.data.data;
}

/** Builds and saves a new itinerary from the wizard answers. */
export const createTripRequest = async (body) => (await api.post("/trips", body)).data.data;

/**
 * The same planning WITHOUT saving: the review step's estimate, and the
 * itinerary a visitor sees before signing up. It needs no account.
 */
export const previewTripRequest = async (body, signal) =>
  (await api.post("/plan/preview", body, { signal })).data.data;

/** `body` must include baseVersion (the version the edit was based on). */
export const updateTripRequest = async (id, body) => (await api.patch(`/trips/${id}`, body)).data.data;

export const setSavedRequest = async (id, saved) =>
  (await api.patch(`/trips/${id}/saved`, { saved })).data.data;

export const deleteTripRequest = async (id) => {
  await api.delete(`/trips/${id}`);
};

/** Saves a what-if scenario as a NEW trip (the original is untouched). */
export const saveSimulationRequest = async (id, scenario) =>
  (await api.post(`/trips/${id}/simulate/save`, scenario)).data.data;
/** "Plan again": a copy of the trip on a new departure date. */
export const duplicateTripRequest = async (id, body) => (await api.post(`/trips/${encodeURIComponent(id)}/duplicate`, body)).data.data;
