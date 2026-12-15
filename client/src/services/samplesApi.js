import api from "./api";

/**
 * Example trips planned by the real planner (public).
 *   { trips: [{ id, title, headline, destinationIds, durationDays, adults, children,
 *               budget, budgetCategory, interests, total, remaining, perPerson,
 *               withinBudget, days: [{ day, title, activities: [name] }] }],
 *     disclaimer }
 */
export const fetchSampleTrips = async (signal) => (await api.get("/samples", { signal })).data.data;
