import { Notification, RefreshToken, Trip, TripComment, TripVersion, User } from "../models/index.js";
import { removeUserFromCollaboration } from "./members.service.js";
import { badRequest, forbidden } from "../utils/httpError.js";
import { verifyPassword } from "../utils/password.js";

const NO_ACCOUNT = () => forbidden("Your account could not be found.", "NO_ACCOUNT");

/**
 * Everything the signed-in person owns, as plain data they can keep.
 * Never included: the password hash, sessions, share links (a link is a key),
 * or anything that belongs to someone else.
 */
export async function exportAccount(userId) {
  const user = await User.findById(userId).select("+favoriteDestinations +hiddenDestinations");
  if (!user) throw NO_ACCOUNT();

  const [trips, notifications, writtenComments] = await Promise.all([
    Trip.find({ user: user._id }).select("+checklist +expenses +readinessConfirmed").sort({ createdAt: 1 }).lean(),
    Notification.find({ user: user._id }).sort({ createdAt: 1 }).lean(),
    TripComment.find({ author: user._id }).sort({ createdAt: 1 }).lean(),
  ]);

  const profile = user.toJSON();
  return {
    exportedAt: new Date().toISOString(),
    profile,
    favoriteDestinations: user.favoriteDestinations ?? [],
    hiddenSuggestions: user.hiddenDestinations ?? [],
    comments: writtenComments.map((comment) => ({ text: comment.text, createdAt: comment.createdAt })),
    trips: trips.map((trip) => {
      const { _id, __v, user: _owner, shareToken: _token, remindersSent: _sent, ...rest } = trip;
      return { id: String(_id), ...rest };
    }),
    notifications: notifications.map((n) => ({
      type: n.type,
      title: n.title,
      message: n.message,
      read: Boolean(n.isRead),
      createdAt: n.createdAt,
    })),
  };
}

/**
 * Deletes the signed-in person's own account and everything in it, after they
 * type their password again. Administrators demote themselves first, so the
 * system is never left without one by accident.
 */
export async function deleteOwnAccount(userId, password) {
  const user = await User.findById(userId).select("+passwordHash");
  if (!user) throw NO_ACCOUNT();

  if (user.role === "admin") {
    throw forbidden("An administrator account cannot be deleted here. Ask another administrator to change your role first.", "CANNOT_DELETE_ADMIN");
  }
  if (!password || !(await verifyPassword(password, user.passwordHash))) {
    throw badRequest(
      "Your password is incorrect.",
      [{ field: "password", message: "Your password is incorrect." }],
      "INVALID_CURRENT_PASSWORD"
    );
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
    removed: {
      trips: trips.deletedCount,
      tripVersions: versions.deletedCount,
      notifications: notifications.deletedCount,
      sessions: sessions.deletedCount,
    },
  };
}
