// Suggestions for the signed-in traveller, built from their own saved
// preferences, trips and favourites. Every query uses the signed-in user's id.

import { Destination, Trip, User } from "../models/index.js";
import { badRequest, notFound } from "../utils/httpError.js";
import { rankDestinations } from "./recommendationRules.js";

export const MAX_HIDDEN = 100;

export async function getRecommendations(userId, limit = 6) {
  const [user, trips, destinations] = await Promise.all([
    User.findById(userId).select("travelPreferences +favoriteDestinations +hiddenDestinations").lean(),
    Trip.find({ user: userId }).select("destinationIds interests").lean(),
    Destination.find({ status: "active" }).select("slug interests costPerDay altitudeM rating").lean(),
  ]);
  if (!user) throw notFound("Your account could not be found.", "NO_ACCOUNT");

  const result = rankDestinations({
    destinations,
    profile: user.travelPreferences ?? {},
    history: {
      interests: trips.flatMap((trip) => trip.interests ?? []),
      plannedSlugs: trips.flatMap((trip) => trip.destinationIds ?? []),
    },
    favourites: user.favoriteDestinations ?? [],
    hidden: user.hiddenDestinations ?? [],
    limit,
  });

  return { ...result, hidden: user.hiddenDestinations ?? [] };
}

async function hiddenOf(userId) {
  const user = await User.findById(userId).select("+hiddenDestinations").lean();
  return user?.hiddenDestinations ?? [];
}

/** Hides one suggestion. Hiding one that is already hidden changes nothing. */
export async function hideDestination(userId, slug) {
  const destination = await Destination.findOne({ slug, status: "active" }).select("slug").lean();
  if (!destination) throw notFound("Destination not found.", "DESTINATION_NOT_FOUND");

  const current = await hiddenOf(userId);
  if (current.includes(slug)) return current;
  if (current.length >= MAX_HIDDEN) {
    throw badRequest(`You can hide up to ${MAX_HIDDEN} places. Show some again first.`, undefined, "HIDDEN_FULL");
  }

  const user = await User.findByIdAndUpdate(userId, { $addToSet: { hiddenDestinations: slug } }, { returnDocument: "after" })
    .select("+hiddenDestinations")
    .lean();
  return user?.hiddenDestinations ?? [];
}

export async function showDestination(userId, slug) {
  const user = await User.findByIdAndUpdate(userId, { $pull: { hiddenDestinations: slug } }, { returnDocument: "after" })
    .select("+hiddenDestinations")
    .lean();
  return user?.hiddenDestinations ?? [];
}

export async function showAllDestinations(userId) {
  await User.updateOne({ _id: userId }, { $set: { hiddenDestinations: [] } });
  return [];
}
