import { escapeRegex } from "../utils/regex.js";

// Sorting by cost uses a figure the database does not store (it is
// calculated), so those sorts are done in memory. A user has at most
// MAX_TRIPS_PER_USER trips, so that is always the complete list.
export const COST_SORTS = new Set(["cost", "-cost"]);

export const TRIP_SORTS = Object.freeze({
  newest: { createdAt: -1, _id: -1 },
  oldest: { createdAt: 1, _id: 1 },
  departure: { departureDate: 1, _id: 1 },
  "-departure": { departureDate: -1, _id: -1 },
  title: { title: 1, _id: 1 },
  "-title": { title: -1, _id: -1 },
});

/**
 * The database filter for a user's trip list. The owner is ALWAYS in it.
 * "today" is "YYYY-MM-DD" in Nepal time; the status rules match
 * getTripStatus() in the cost model.
 */
export function buildTripFilter(userId, query, today) {
  const filter = { user: userId };

  if (query.saved !== undefined) filter.saved = query.saved;

  if (query.status === "upcoming") filter.departureDate = { $gt: today };
  if (query.status === "completed") filter.returnDate = { $lt: today };
  if (query.status === "ongoing") {
    filter.departureDate = { $lte: today };
    filter.returnDate = { $gte: today };
  }

  // Searches the title and the destination slugs (for example "pokhara").
  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [{ title: pattern }, { destinationIds: pattern }];
  }
  return filter;
}