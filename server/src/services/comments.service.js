// Short comments on a trip. Any member can read and write (the owner included).
// An author can delete their own comment; the owner can delete any.

import { COMMENT_MAX_LENGTH, MAX_COMMENTS_PER_TRIP } from "../constants.js";
import { TripComment, User } from "../models/index.js";
import { badRequest, notFound } from "../utils/httpError.js";
import { findTripFor } from "./tripStore.service.js";

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const SHOWN = 100; // the newest comments

async function toItems(comments, userId, role) {
  const ids = [...new Set(comments.map((comment) => String(comment.author)))];
  const users = ids.length ? await User.find({ _id: { $in: ids } }).select("fullName").lean() : [];
  const names = new Map(users.map((user) => [String(user._id), user.fullName]));

  return comments.map((comment) => {
    const mine = String(comment.author) === String(userId);
    return {
      id: String(comment._id),
      text: comment.text,
      authorName: names.get(String(comment.author)) ?? "",
      mine,
      canDelete: mine || role === "owner",
      createdAt: comment.createdAt,
    };
  });
}

export async function listComments(userId, tripId) {
  const trip = await findTripFor(userId, tripId, "view");
  const comments = await TripComment.find({ trip: trip._id }).sort({ createdAt: -1 }).limit(SHOWN).lean();
  return toItems(comments.reverse(), userId, trip.accessRole);
}

export async function addComment(userId, tripId, text) {
  const trip = await findTripFor(userId, tripId, "view");

  if ((await TripComment.countDocuments({ trip: trip._id })) >= MAX_COMMENTS_PER_TRIP) {
    throw badRequest(`This trip has ${MAX_COMMENTS_PER_TRIP} comments, the most allowed. Delete some first.`, undefined, "COMMENTS_FULL");
  }

  const created = await TripComment.create({ trip: trip._id, author: userId, text: String(text).slice(0, COMMENT_MAX_LENGTH) });
  return (await toItems([created.toObject()], userId, trip.accessRole))[0];
}

export async function deleteComment(userId, tripId, commentId) {
  const trip = await findTripFor(userId, tripId, "view");
  if (typeof commentId !== "string" || !OBJECT_ID.test(commentId)) throw notFound("Comment not found.", "COMMENT_NOT_FOUND");

  const filter = { _id: commentId, trip: trip._id };
  if (trip.accessRole !== "owner") filter.author = userId; // others delete only their own

  const result = await TripComment.deleteOne(filter);
  if (result.deletedCount === 0) throw notFound("Comment not found.", "COMMENT_NOT_FOUND");
  return { deleted: true };
}
