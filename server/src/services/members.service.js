// Sharing a trip with other people (Module 9). The owner invites by email address;
// the invited person accepts or declines. Two roles:
//   viewer  reads the trip, its budget, readiness, checklist and expenses
//   editor  also edits days, notes, checklist, expenses and readiness confirmations
// Only the owner changes who is a member, deletes the trip, makes share links, or
// uses planning tools (regenerate, optimizer, what-if, restore). Nothing here
// shows anyone's email address except the invitations the owner typed.

import { INVITE_DAYS, MAX_MEMBERS, MAX_PENDING_INVITES } from "../constants.js";
import { Trip, TripComment, TripInvite, User } from "../models/index.js";
import { badRequest, forbidden, notFound } from "../utils/httpError.js";
import { createNotification } from "./notifications.service.js";
import { findOwnedTrip, findTripFor } from "./tripStore.service.js";

const OBJECT_ID = /^[a-f0-9]{24}$/i;
const NO_INVITE = () => notFound("Invitation not found.", "INVITE_NOT_FOUND");
const NO_MEMBER = () => notFound("Member not found.", "MEMBER_NOT_FOUND");

const idOf = (value) => String(value);

async function membersOf(tripId) {
  const doc = await Trip.findById(tripId).select("+members").lean();
  return doc?.members ?? [];
}

async function namesOf(ids) {
  if (ids.length === 0) return new Map();
  const users = await User.find({ _id: { $in: ids } }).select("fullName").lean();
  return new Map(users.map((user) => [idOf(user._id), user.fullName]));
}

/** Who is on the trip. Any member can read it; only the owner sees ids and pending invitations. */
export async function listMembers(userId, tripId) {
  const trip = await findTripFor(userId, tripId, "view");
  const isOwner = trip.accessRole === "owner";

  const members = await membersOf(trip._id);
  const names = await namesOf([trip.user, ...members.map((member) => member.user)]);

  const result = {
    role: trip.accessRole,
    owner: { name: names.get(idOf(trip.user)) ?? "" },
    members: members.map((member) => ({
      ...(isOwner ? { userId: idOf(member.user) } : {}),
      name: names.get(idOf(member.user)) ?? "",
      role: member.role,
      you: idOf(member.user) === idOf(userId),
      addedAt: member.addedAt,
    })),
    limits: { maxMembers: MAX_MEMBERS, inviteDays: INVITE_DAYS },
  };

  if (isOwner) {
    const invites = await TripInvite.find({ trip: trip._id }).sort({ createdAt: 1 }).lean();
    result.invitations = invites.map((invite) => ({ id: idOf(invite._id), email: invite.email, role: invite.role, createdAt: invite.createdAt }));
  }
  return result;
}

/**
 * The owner invites an email address. The answer is the same whether or not that
 * address has an account, or is already a member, so nobody can use it to find
 * out who is registered.
 */
export async function inviteMember(user, tripId, { email, role }) {
  const trip = await findOwnedTrip(user._id, tripId);

  if (email === user.email) throw badRequest("You are the owner of this trip.", undefined, "INVITE_SELF");

  const members = await membersOf(trip._id);
  if (members.length >= MAX_MEMBERS) {
    throw badRequest(`This trip already has the most members allowed (${MAX_MEMBERS}).`, undefined, "TRIP_FULL");
  }

  const existing = await TripInvite.findOne({ trip: trip._id, email }).select("_id").lean();
  if (!existing && (await TripInvite.countDocuments({ trip: trip._id })) >= MAX_PENDING_INVITES) {
    throw badRequest(`This trip already has ${MAX_PENDING_INVITES} waiting invitations. Cancel one first.`, undefined, "TOO_MANY_INVITES");
  }

  const invitee = await User.findOne({ email, status: "active" }).select("_id").lean();
  const alreadyMember = invitee && members.some((member) => idOf(member.user) === idOf(invitee._id));

  if (!alreadyMember) {
    await TripInvite.findOneAndUpdate(
      { trip: trip._id, email },
      {
        $set: {
          role,
          invitedBy: user._id,
          tripTitle: trip.title,
          inviterName: user.fullName,
          expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
        },
      },
      { upsert: true }
    );

    if (invitee) {
      await createNotification(invitee._id, {
        type: "trip",
        title: `${user.fullName} invited you to a trip`,
        message: `Open Shared trips to accept or decline "${trip.title}".`,
        dedupeKey: `invite:${idOf(trip._id)}`,
      });
    }
  }

  return { email, role };
}

export async function cancelInvitation(userId, tripId, inviteId) {
  const trip = await findOwnedTrip(userId, tripId);
  if (typeof inviteId !== "string" || !OBJECT_ID.test(inviteId)) throw NO_INVITE();
  const result = await TripInvite.deleteOne({ _id: inviteId, trip: trip._id });
  if (result.deletedCount === 0) throw NO_INVITE();
  return { cancelled: true };
}

/** What the signed-in person has been invited to. Needs a confirmed email address. */
export async function listMyInvitations(user) {
  if (!user.emailVerifiedAt) return { items: [], needsVerification: true };

  const invites = await TripInvite.find({ email: user.email, expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 }).lean();
  return {
    needsVerification: false,
    items: invites.map((invite) => ({
      id: idOf(invite._id),
      tripTitle: invite.tripTitle,
      inviterName: invite.inviterName,
      role: invite.role,
      createdAt: invite.createdAt,
    })),
  };
}

async function findMyInvite(user, inviteId) {
  if (typeof inviteId !== "string" || !OBJECT_ID.test(inviteId)) throw NO_INVITE();
  // The address must be the signed-in person's own, so a guessed id finds nothing.
  const invite = await TripInvite.findOne({ _id: inviteId, email: user.email });
  if (!invite) throw NO_INVITE();
  return invite;
}

export async function acceptInvitation(user, inviteId) {
  if (!user.emailVerifiedAt) {
    throw forbidden("Confirm your email address to accept invitations.", "EMAIL_NOT_VERIFIED");
  }
  const invite = await findMyInvite(user, inviteId);

  const trip = await Trip.findById(invite.trip).select("user title").lean();
  if (!trip || idOf(trip.user) === idOf(user._id)) {
    await TripInvite.deleteOne({ _id: invite._id });
    throw NO_INVITE();
  }

  // One conditional write: not already a member, and still room.
  const result = await Trip.updateOne(
    {
      _id: trip._id,
      "members.user": { $ne: user._id },
      $expr: { $lt: [{ $size: { $ifNull: ["$members", []] } }, MAX_MEMBERS] },
    },
    { $push: { members: { user: user._id, role: invite.role, addedAt: new Date() } } },
    { timestamps: false }
  );

  if (result.matchedCount === 0) {
    const entry = await Trip.findOne({ _id: trip._id, "members.user": user._id }).select("_id").lean();
    if (!entry) throw badRequest(`This trip already has the most members allowed (${MAX_MEMBERS}).`, undefined, "TRIP_FULL");
  } else {
    await createNotification(trip.user, {
      type: "trip",
      title: `${user.fullName} joined your trip`,
      message: `${user.fullName} accepted your invitation to "${trip.title}".`,
    });
  }

  await TripInvite.deleteOne({ _id: invite._id });
  return { tripId: idOf(trip._id) };
}

export async function declineInvitation(user, inviteId) {
  const invite = await findMyInvite(user, inviteId);
  await TripInvite.deleteOne({ _id: invite._id });
  return { declined: true };
}

/** A member leaves. The owner cannot leave: they delete the trip instead. */
export async function leaveTrip(userId, tripId) {
  const trip = await findTripFor(userId, tripId, "view");
  if (trip.accessRole === "owner") {
    throw badRequest("The owner cannot leave a trip. Delete it instead.", undefined, "OWNER_CANNOT_LEAVE");
  }
  await Trip.updateOne({ _id: trip._id }, { $pull: { members: { user: userId } } }, { timestamps: false });
  return { left: true };
}

function memberId(value) {
  if (typeof value !== "string" || !OBJECT_ID.test(value)) throw NO_MEMBER();
  return value;
}

export async function removeMember(ownerId, tripId, userId) {
  const trip = await findOwnedTrip(ownerId, tripId);
  const result = await Trip.updateOne({ _id: trip._id, "members.user": memberId(userId) }, { $pull: { members: { user: userId } } }, { timestamps: false });
  if (result.matchedCount === 0) throw NO_MEMBER();
  return { removed: true };
}

export async function setMemberRole(ownerId, tripId, userId, role) {
  const trip = await findOwnedTrip(ownerId, tripId);
  const result = await Trip.updateOne(
    { _id: trip._id, "members.user": memberId(userId) },
    { $set: { "members.$.role": role } },
    { timestamps: false }
  );
  if (result.matchedCount === 0) throw NO_MEMBER();
  return { role };
}

/** Trips other people shared with this person. Only the basics: no plan, no notes. */
export async function listSharedWithMe(userId) {
  const docs = await Trip.find(
    { "members.user": userId },
    { "members.$": 1, title: 1, destinationIds: 1, departureDate: 1, returnDate: 1, user: 1 }
  )
    .sort({ departureDate: 1 })
    .lean();

  const names = await namesOf(docs.map((doc) => doc.user));
  return docs.map((doc) => ({
    id: idOf(doc._id),
    title: doc.title,
    destinationIds: doc.destinationIds,
    departureDate: doc.departureDate,
    returnDate: doc.returnDate,
    ownerName: names.get(idOf(doc.user)) ?? "",
    role: doc.members?.[0]?.role,
  }));
}

/**
 * Removes a person from everything shared: their memberships, the invitations they
 * sent or received, and their comments. Called when an account is deleted.
 */
export async function removeUserFromCollaboration(user) {
  // Trips this person owns are deleted by the caller: their invitations and comments go too.
  const owned = (await Trip.find({ user: user._id }).select("_id").lean()).map((trip) => trip._id);
  await Promise.all([
    TripInvite.deleteMany({ trip: { $in: owned } }),
    TripComment.deleteMany({ trip: { $in: owned } }),
    Trip.updateMany({ "members.user": user._id }, { $pull: { members: { user: user._id } } }, { timestamps: false }),
    TripInvite.deleteMany({ $or: [{ invitedBy: user._id }, { email: user.email }] }),
    TripComment.deleteMany({ author: user._id }),
  ]);
}
