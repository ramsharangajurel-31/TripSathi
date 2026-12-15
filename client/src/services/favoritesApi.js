import api from "./api";

// Calls to /api/users/favorites: the destinations a signed-in user saved.
// The server keeps only the destination slugs.

export const fetchFavorites = async () => (await api.get("/users/favorites")).data.data.slugs;

export const addFavoriteRequest = async (slug) =>
  (await api.put(`/users/favorites/${encodeURIComponent(slug)}`)).data.data.slugs;

export const removeFavoriteRequest = async (slug) =>
  (await api.delete(`/users/favorites/${encodeURIComponent(slug)}`)).data.data.slugs;
