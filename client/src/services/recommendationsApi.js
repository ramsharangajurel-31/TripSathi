import api from "./api";

// Calls to /api/users/recommendations: suggested destinations for the signed-in
// traveller (with the reasons), and the ones they chose to hide.

export const fetchRecommendations = async () => (await api.get("/users/recommendations")).data.data;

export const hideSuggestionRequest = async (slug) =>
  (await api.put(`/users/recommendations/hidden/${encodeURIComponent(slug)}`)).data.data.hidden;

export const showAllSuggestionsRequest = async () => (await api.delete("/users/recommendations/hidden")).data.data.hidden;
