import api from "./api";

// GET /api/trips/:id/sustainability: indicative travel emissions of a trip for each way of
// getting around, worked out by the server.
export const fetchSustainability = async (id) => (await api.get(`/trips/${encodeURIComponent(id)}/sustainability`)).data.data;
