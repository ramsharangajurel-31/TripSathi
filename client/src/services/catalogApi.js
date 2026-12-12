import api from "./api";

// Reads of the public catalog (/api/destinations, /api/activities).
// The server's records are reshaped here so components keep the same field
// names they always used: `id` is the slug ("pokhara"), `image` is one
// address, and an activity's `destinationId` is the destination's slug.

export function toDestination(record) {
  return {
    id: record.slug,
    name: record.name,
    province: record.province,
    tagline: record.tagline,
    description: record.description,
    image: record.images?.[0]?.url || "",
    interests: record.interests || [],
    bestSeason: record.bestSeason,
    altitudeM: record.altitudeM,
    recommendedDays: record.recommendedDays,
    rating: record.rating ?? 0,
    popular: Boolean(record.popular),
    featured: Boolean(record.featured),
    costPerDay: record.costPerDay,
    fromKathmandu: record.fromKathmandu,
  };
}

export function toActivity(record) {
  return {
    id: record.id,
    name: record.name,
    destinationId: record.destination?.slug || "",
    category: record.category,
    description: record.description,
    durationHours: record.durationHours,
    costPerPerson: record.costPerPerson,
    intensity: record.intensity,
    bestTime: record.bestTime,
  };
}

// The catalog is small (about 10 destinations, 40 activities); 100 is the
// server's page limit.
const ALL = { limit: 100 };

export const fetchDestinations = async () =>
  (await api.get("/destinations", { params: { ...ALL, sort: "name" } })).data.data.map(toDestination);

export const fetchActivities = async () =>
  (await api.get("/activities", { params: ALL })).data.data.map(toActivity);