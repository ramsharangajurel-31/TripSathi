// Notifications: created by the SERVER when something happens, read and
// managed by their owner. Every query includes the owner, so nobody can see
// or change somebody else's notifications by guessing an id.

import { Notification } from "../models/index.js";
import { notFound } from "../utils/httpError.js";
import { logger } from "../utils/logger.js";
import { getPaging, paginationMeta } from "../utils/pagination.js";
import { getTripCosts } from "./planner/costs.js";

export const MAX_NOTIFICATIONS_PER_USER = 200;

const OBJECT_ID = /^[a-f0-9]{24}$/i;

// One answer for "does not exist", "belongs to someone else" and "not even a
// valid id", so the response never reveals which ids exist.
const NOT_FOUND = () => notFound("Notification not found.", "NOTIFICATION_NOT_FOUND");

export const budgetAlertKey = (tripId) => `budget-over:${tripId}`;

// ---------- Creating ----------

// Notifications are secondary: a failure here must never undo or block what
// the user actually did. It is logged, never hidden.
async function safely(label, action) {
  try {
    return await action();
  } catch (error) {
    logger.error({ err: error, notification: label }, "Could not create a notification");
    return null;
  }
}

// Keeps the newest MAX_NOTIFICATIONS_PER_USER and removes the rest.
async function prune(userId) {
  if ((await Notification.countDocuments({ user: userId })) <= MAX_NOTIFICATIONS_PER_USER) return;

  const surplus = await Notification.find({ user: userId })
    .sort({ createdAt: -1, _id: -1 })
    .skip(MAX_NOTIFICATIONS_PER_USER)
    .select("_id")
    .lean();

  if (surplus.length > 0) {
    await Notification.deleteMany({ user: userId, _id: { $in: surplus.map((item) => item._id) } });
  }
}

/**
 * Creates one notification. With a dedupeKey, a second one with the same key
 * is silently skipped (returns null): the database's unique index decides, so
 * two requests at the same moment cannot both create it.
 */
export async function createNotification(userId, { type = "system", title, message, trip, dedupeKey }) {
  try {
    const created = await Notification.create({
      user: userId,
      type,
      title: String(title).slice(0, 140),
      message,
      trip,
      dedupeKey,
    });
    await prune(userId);
    return created;
  } catch (error) {
    if (error?.code === 11000) return null; // this alert already exists
    throw error;
  }
}

// The "over budget" alert: one per trip while it is over budget, gone once it
// is back within budget (a resolved alert is noise).
async function syncBudgetAlert(userId, trip) {
  const key = budgetAlertKey(trip._id);

  if (getTripCosts(trip.toObject()).isOverBudget) {
    await createNotification(userId, {
      type: "budget",
      title: `${trip.title} is over budget`,
      message: "The estimated cost is above your budget. Open the trip to review it and see lower-cost alternatives.",
      trip: trip._id,
      dedupeKey: key,
    });
  } else {
    await Notification.deleteOne({ user: userId, dedupeKey: key });
  }
}

export const notifyWelcome = (userId) =>
  safely("welcome", () =>
    createNotification(userId, {
      type: "system",
      title: "Welcome to TripSathi",
      message: "Your account is ready. Create a trip to get a day-by-day plan with costs in NPR.",
    })
  );

export const notifyTripCreated = (userId, trip) =>
  safely("trip-created", async () => {
    await createNotification(userId, {
      type: "trip",
      title: `Itinerary ready: ${trip.title}`,
      message: "Review the day-by-day plan and the cost breakdown before you travel.",
      trip: trip._id,
    });
    await syncBudgetAlert(userId, trip);
  });

export const notifyWhatIfCopy = (userId, trip) =>
  safely("what-if-copy", async () => {
    await createNotification(userId, {
      type: "trip",
      title: `What-if trip created: ${trip.title}`,
      message: "Review the simulated itinerary. All figures are simulated estimates.",
      trip: trip._id,
    });
    await syncBudgetAlert(userId, trip);
  });

/** Call after a trip changes (edit, regenerate, restore). */
export const notifyBudgetStatus = (userId, trip) =>
  safely("budget-status", () => syncBudgetAlert(userId, trip));

/** Call when a trip is deleted: its budget alert goes, the rest lose their link. */
export const cleanupTripNotifications = (userId, tripId) =>
  safely("trip-cleanup", async () => {
    await Notification.deleteOne({ user: userId, dedupeKey: budgetAlertKey(tripId) });
    await Notification.updateMany({ user: userId, trip: tripId }, { $unset: { trip: "" } });
  });

// ---------- Reading and managing ----------

/** The database filter for a user's list. The owner is ALWAYS in it. */
export function buildNotificationFilter(userId, query) {
  const filter = { user: userId };

  if (query.read !== undefined) filter.isRead = query.read;
  if (query.type) filter.type = query.type;
  return filter;
}

export const countUnread = (userId) => Notification.countDocuments({ user: userId, isRead: false });

export async function listNotifications(userId, query) {
  const { page, limit, skip } = getPaging(query);
  const filter = buildNotificationFilter(userId, query);

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    countUnread(userId),
  ]);

  return { items, meta: { ...paginationMeta(page, limit, total), unreadCount } };
}

async function findOwned(userId, id) {
  if (typeof id !== "string" || !OBJECT_ID.test(id)) throw NOT_FOUND();

  const found = await Notification.findOne({ _id: id, user: userId });
  if (!found) throw NOT_FOUND();
  return found;
}

/** Marks one as read. Repeating it changes nothing (readAt keeps its first value). */
export async function markRead(userId, id) {
  const found = await findOwned(userId, id);

  if (!found.isRead) {
    await Notification.updateOne({ _id: found._id, user: userId, isRead: false }, { $set: { isRead: true, readAt: new Date() } });
    return findOwned(userId, id);
  }
  return found;
}

export async function markAllRead(userId) {
  const result = await Notification.updateMany({ user: userId, isRead: false }, { $set: { isRead: true, readAt: new Date() } });
  return result.modifiedCount;
}

export async function deleteNotification(userId, id) {
  const found = await findOwned(userId, id);
  await Notification.deleteOne({ _id: found._id, user: userId });
}