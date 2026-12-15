import api from "./api";

/**
 * The driving route through destinations, in the given order (slugs).
 *   { stops: [{ slug, name, latitude, longitude }],
 *     legs: [{ from, to, distanceKm, durationMinutes, geometry: [[lat, lng], ...],
 *              source: "osrm" | "straight" }] }
 * A "straight" leg means road routing was not available and a straight line is
 * drawn instead.
 */
export const fetchTripRoute = async (slugs, signal) =>
  (await api.get("/maps/route", { params: { stops: slugs.join(",") }, signal })).data.data;

/**
 * Every active destination with a point, for the home page map (public).
 *   [{ slug, name, province, tagline, latitude, longitude }]
 */
export const fetchMapPlaces = async (signal) => (await api.get("/maps/places", { signal })).data.data;

/**
 * Every attraction that has a saved location (public). Attractions without a
 * location are not included.
 *   [{ id, name, type, destination, destinationName, province, latitude, longitude }]
 */
export const fetchMapAttractions = async (signal) => (await api.get("/maps/attractions", { signal })).data.data;
