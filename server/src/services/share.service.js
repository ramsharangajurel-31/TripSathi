// Read-only sharing of a trip by link. The owner makes the link and can end
// it at any time. The link holds a long random token, so it cannot be guessed;
// whoever has it sees the itinerary, its costs and its route, and nothing else
// (not the owner, the notes, the checklist or the trip's id).

import crypto from "node:crypto";

import { Trip } from "../models/index.js";
import { notFound } from "../utils/httpError.js";
import { serializeSharedTrip } from "./tripSerializer.js";
import { findOwnedTrip } from "./tripStore.service.js";

export const SHARE_TOKEN = /^[A-Za-z0-9_-]{32}$/;

// 24 random bytes give 32 URL-safe characters.
export const newShareToken = () => crypto.randomBytes(24).toString("base64url");

const status = (trip) => (trip?.shareToken ? { shared: true, token: trip.shareToken, sharedAt: trip.sharedAt } : { shared: false });

async function readShare(userId, tripId) {
  const owned = await findOwnedTrip(userId, tripId); // 404 for a trip that is not theirs
  const trip = await Trip.findById(owned._id).select("+shareToken +sharedAt").lean();
  return { owned, trip };
}

export async function getShare(userId, tripId) {
  return status((await readShare(userId, tripId)).trip);
}

/** Makes the link. Asking again returns the same link. */
export async function startShare(userId, tripId) {
  const { owned, trip } = await readShare(userId, tripId);
  if (trip.shareToken) return status(trip);

  const shareToken = newShareToken();
  const sharedAt = new Date();
  await Trip.updateOne({ _id: owned._id, user: owned.user }, { $set: { shareToken, sharedAt } }, { timestamps: false });
  return status({ shareToken, sharedAt });
}

/** Ends the sharing: the old link stops working at once. */
export async function stopShare(userId, tripId) {
  const { owned } = await readShare(userId, tripId);
  await Trip.updateOne({ _id: owned._id, user: owned.user }, { $unset: { shareToken: 1, sharedAt: 1 } }, { timestamps: false });
  return { shared: false };
}

/** What a visitor with the link sees. One answer for every kind of "no". */
export async function getSharedTrip(token) {
  const missing = () => notFound("This link does not work. The trip may no longer be shared.", "SHARE_NOT_FOUND");
  if (typeof token !== "string" || !SHARE_TOKEN.test(token)) throw missing();

  const trip = await Trip.findOne({ shareToken: token });
  if (!trip) throw missing();

  return serializeSharedTrip(trip.toJSON());
}

/** The full stored trip behind a share link, for copying. Same "no" for every failure. */
export async function findSharedTripPlain(token) {
  const missing = () => notFound("This link does not work. The trip may no longer be shared.", "SHARE_NOT_FOUND");
  if (typeof token !== "string" || !SHARE_TOKEN.test(token)) throw missing();

  const trip = await Trip.findOne({ shareToken: token });
  if (!trip) throw missing();
  return trip.toObject();
}
