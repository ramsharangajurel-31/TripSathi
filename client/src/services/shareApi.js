import api from "./api";

// Sharing a trip by link. The first three need a signed-in owner; the last one
// is public (the person opening the link does not need an account).

const path = (tripId) => `/trips/${encodeURIComponent(tripId)}/share`;

export const fetchShare = async (tripId) => (await api.get(path(tripId))).data.data;
export const startShareRequest = async (tripId) => (await api.post(path(tripId))).data.data;
export const stopShareRequest = async (tripId) => (await api.delete(path(tripId))).data.data;

export const fetchSharedTrip = async (token, signal) =>
  (await api.get(`/shared/${encodeURIComponent(token)}`, { signal })).data.data;

/** The page address a visitor opens. */
export const shareUrl = (token) => `${window.location.origin}/shared/${token}`;

/** A signed-in visitor copies a shared trip onto their own dates. Resolves to their new trip. */
export const copySharedTripRequest = async (token, body) =>
  (await api.post(`/shared/${encodeURIComponent(token)}/copy`, body)).data.data;
