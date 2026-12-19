import { Notification, RefreshToken, Trip, TripVersion, User } from "../models/index.js";
import { conflict, forbidden, notFound } from "../utils/httpError.js";
import { getPaging, paginationMeta } from "../utils/pagination.js";
import { escapeRegex } from "../utils/regex.js";
import { removeUserFromCollaboration } from "./members.service.js";
import { revokeAllForUser } from "./session.service.js";

const USER_NOT_FOUND = () => notFound("User not found.", "USER_NOT_FOUND");

export function buildUserFilter(query) {
  const filter = {};

  if (query.role) filter.role = query.role;
  if (query.status) filter.status = query.status;

  if (query.q) {
    const pattern = new RegExp(escapeRegex(query.q), "i");
    filter.$or = [{ fullName: pattern }, { email: pattern }, { phone: pattern }];
  }
  return filter;
}

const SORTS = {
  name: { fullName: 1 },
  "-name": { fullName: -1 },
  email: { email: 1 },
  "-email": { email: -1 },
  createdAt: { createdAt: 1 },
  "-createdAt": { createdAt: -1 },
};

/** How many trips each of these users has: Map(userId -> number). */
async function tripCounts(userIds) {
  const rows = await Trip.aggregate([
    { $match: { user: { $in: userIds } } },
    { $group: { _id: "$user", count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

/** Everyone's account, without passwords (passwordHash is never selected). */
export async function listUsers(query) {
  const { page, limit, skip } = getPaging(query);
  const filter = buildUserFilter(query);
  const sort = { ...(SORTS[query.sort] ?? SORTS["-createdAt"]), _id: 1 };

  const [users, total] = await Promise.all([
    User.find(filter).sort(sort).collation({ locale: "en" }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  // Only the NUMBER of trips is shown: trips themselves are private.
  const counts = await tripCounts(users.map((user) => user._id));
  const items = users.map((user) => ({ ...user.toJSON(), tripCount: counts.get(String(user._id)) ?? 0 }));

  return { items, meta: paginationMeta(page, limit, total) };
}

export async function getUser(userId) {
  const user = await User.findById(userId);
  if (!user) throw USER_NOT_FOUND();

  const [trips, notifications] = await Promise.all([
    Trip.countDocuments({ user: user._id }),
    Notification.countDocuments({ user: user._id }),
  ]);
  return { ...user.toJSON(), tripCount: trips, notificationCount: notifications };
}

// An administrator cannot lock themselves out or remove their own account.
// (That also means there is always one active administrator left: the one
// making the request.)
function refuseSelf(actor, userId) {
  if (String(actor._id) === String(userId)) {
    throw conflict("You cannot do this to your own account.", "CANNOT_MODIFY_SELF");
  }
}

/** Activates or deactivates an account. Deactivating ends every session at once. */
export async function setUserStatus(actor, userId, status) {
  refuseSelf(actor, userId);

  const user = await User.findById(userId);
  if (!user) throw USER_NOT_FOUND();

  if (user.status !== status) {
    user.status = status;
    if (status === "inactive") user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();
  }
  if (status === "inactive") await revokeAllForUser(user._id, "logout");

  return getUser(user._id);
}

/** Deletes an account and everything that belongs to it. */
export async function deleteUser(actor, userId) {
  refuseSelf(actor, userId);

  const user = await User.findById(userId);
  if (!user) throw USER_NOT_FOUND();
  if (user.role === "admin") {
    throw forbidden("Demote this administrator before deleting the account.", "CANNOT_DELETE_ADMIN");
  }

  // Sign-in is blocked first, so nothing new can be created while we clean up.
  await User.updateOne({ _id: user._id }, { $set: { status: "inactive" }, $inc: { tokenVersion: 1 } });
  await removeUserFromCollaboration(user);

  const [trips, versions, notifications, sessions] = await Promise.all([
    Trip.deleteMany({ user: user._id }),
    TripVersion.deleteMany({ user: user._id }),
    Notification.deleteMany({ user: user._id }),
    RefreshToken.deleteMany({ user: user._id }),
  ]);
  await User.deleteOne({ _id: user._id });

  return {
    id: String(user._id),
    removed: {
      trips: trips.deletedCount,
      tripVersions: versions.deletedCount,
      notifications: notifications.deletedCount,
      sessions: sessions.deletedCount,
    },
  };
}
