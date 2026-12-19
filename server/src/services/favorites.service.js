// Favourite destinations: a short list of destination slugs on the user.
// Every query uses the signed-in user's id, so nobody can read or change
// somebody else's list.

import { Destination, User } from "../models/index.js";
import { notFound, badRequest } from "../utils/httpError.js";

export const MAX_FAVORITES = 100;

/** The user's favourite slugs, in the order they were added. */
export async function listFavorites(userId) {
  const user = await User.findById(userId).select("favoriteDestinations").lean();
  return user?.favoriteDestinations ?? [];
}

/** Adds a destination. Adding one that is already there changes nothing. */
export async function addFavorite(userId, slug) {
  const destination = await Destination.findOne({ slug, status: "active" }).select("slug").lean();
  if (!destination) throw notFound("Destination not found.", "DESTINATION_NOT_FOUND");

  const current = await listFavorites(userId);
  if (current.includes(slug)) return current;
  if (current.length >= MAX_FAVORITES) {
    throw badRequest(`You can keep up to ${MAX_FAVORITES} favourite places. Remove one first.`, undefined, "FAVORITES_FULL");
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { $addToSet: { favoriteDestinations: slug } },
    { returnDocument: "after" }
  )
    .select("favoriteDestinations")
    .lean();

  return user?.favoriteDestinations ?? [];
}

/** Removes a destination. Removing one that is not there changes nothing. */
export async function removeFavorite(userId, slug) {
  const user = await User.findByIdAndUpdate(userId, { $pull: { favoriteDestinations: slug } }, { returnDocument: "after" })
    .select("favoriteDestinations")
    .lean();

  return user?.favoriteDestinations ?? [];
}
