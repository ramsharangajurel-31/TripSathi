import api from "./api";

// Calls to /api/trips/:id/checklist: a trip's packing and to-do list.

const path = (tripId) => `/trips/${encodeURIComponent(tripId)}/checklist`;

export const fetchChecklist = async (tripId) => (await api.get(path(tripId))).data.data.items;

export const saveChecklistRequest = async (tripId, items) => (await api.put(path(tripId), { items })).data.data.items;

export const resetChecklistRequest = async (tripId) => (await api.delete(path(tripId))).data.data.items;
