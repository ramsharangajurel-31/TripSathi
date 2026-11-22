// Storage rules for trips. Every function that touches a trip takes the
// OWNER's id and puts it in the query, so there is no way to read, change or
// delete somebody else's trip by guessing its id. Nobody gets an exception:
// not even administrators (trips are private).

import { Trip, TripVersion } from "../models/index.js";
import { cleanupTripNotifications } from "./notifications.service.js";
import { notFound, unauthorized } from "../utils/httpError.js";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

export const MAX_VERSIONS = 30;

// One answer for "does not exist", "belongs to someone else" and "not even a
// valid id", so the response never reveals which ids exist.
const NOT_FOUND = () => notFound("Trip not found.", "TRIP_NOT_FOUND");

// A missing owner must never turn into a query that matches every trip.
function requireOwner(userId) {
  if (!userId) throw unauthorized("You need to sign in.", "NOT_AUTHENTICATED");
}

/** Returns the trip if (and only if) this user owns it; otherwise a 404. */
export async function findOwnedTrip(userId, tripId) {
  requireOwner(userId);
  if (typeof tripId !== "string" || !OBJECT_ID.test(tripId)) throw NOT_FOUND();

  const trip = await Trip.findOne({ _id: tripId, user: userId });
  if (!trip) throw NOT_FOUND();
  return trip;
}

/**
 * Stores a snapshot of the trip's CURRENT state under its current version
 * number, then keeps only the newest MAX_VERSIONS snapshots of that trip.
 * Call it after the trip has been saved with its new version number.
 */
export async function recordVersion(trip, reason) {
  const plain = trip.toObject();

  await TripVersion.create({
    trip: trip._id,
    user: trip.user,
    version: trip.version,
    reason,
    snapshot: {
      title: plain.title,
      departureDate: plain.departureDate,
      returnDate: plain.returnDate,
      travelers: plain.travelers,
      budget: plain.budget,
      notes: plain.notes,
      days: plain.days,
    },
  });

  const newest = await TripVersion.find({ trip: trip._id }).sort({ version: -1 }).limit(MAX_VERSIONS).select("_id").lean();

  if (newest.length === MAX_VERSIONS) {
    await TripVersion.deleteMany({ trip: trip._id, _id: { $nin: newest.map((item) => item._id) } });
  }
}

/**
 * Deletes a trip and its history. The trip goes first: if the second step
 * ever failed, the leftover versions could not be reached (every query needs
 * the trip) and are harmless, whereas deleting the history first could cost
 * an intact trip its history.
 */
export async function deleteOwnedTrip(userId, tripId) {
  const trip = await findOwnedTrip(userId, tripId);

    await Trip.deleteOne({ _id: trip._id, user: userId });
  await TripVersion.deleteMany({ trip: trip._id });
  await cleanupTripNotifications(userId, trip._id);
  return trip;
}
