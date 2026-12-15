// A trip's packing list and to-do list. It is stored on the trip but is NOT
// part of the plan: ticking an item does not change the trip's version, its
// "updated" time or its history. Only the owner can read or change it.

import { Trip } from "../models/index.js";
import { buildChecklist } from "./checklistBuilder.js";
import { findOwnedTrip } from "./tripStore.service.js";

async function read(userId, tripId) {
  const owned = await findOwnedTrip(userId, tripId); // 404 for a trip that is not theirs
  const trip = await Trip.findById(owned._id).select("+checklist departureDate interests travelers").lean();
  return { owned, trip };
}

async function store(trip, items) {
  await Trip.updateOne({ _id: trip._id, user: trip.user }, { $set: { checklist: items } }, { timestamps: false });
  return items;
}

/** The list. The first time, it is made from the trip and saved. */
export async function getChecklist(userId, tripId) {
  const { owned, trip } = await read(userId, tripId);
  if (Array.isArray(trip.checklist)) return trip.checklist.map(toItem);

  return store(owned, buildChecklist(trip));
}

/** Replaces the whole list with what the person sent (already validated). */
export async function saveChecklist(userId, tripId, items) {
  const { owned } = await read(userId, tripId);
  return store(owned, items.map(toItem));
}

/** Throws away the person's changes and makes the suggested list again. */
export async function resetChecklist(userId, tripId) {
  const { owned, trip } = await read(userId, tripId);
  return store(owned, buildChecklist(trip));
}

const toItem = (entry) => ({
  id: entry.id,
  group: entry.group,
  label: entry.label,
  done: Boolean(entry.done),
  custom: Boolean(entry.custom),
});
