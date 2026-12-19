// A trip's real spending. Stored on the trip but not part of the plan:
// adding an expense does not change the trip's version, its "updated" time or
// its history. Only the owner can read or change it.

import { Trip } from "../models/index.js";
import { summarizeExpenses } from "./expenseSummary.js";
import { findTripFor } from "./tripStore.service.js";

const toItem = (entry) => ({
  id: entry.id,
  date: entry.date,
  category: entry.category,
  amount: entry.amount,
  note: entry.note ?? "",
});

async function load(userId, tripId, need = "edit") {
  const owned = await findTripFor(userId, tripId, need); // 404 for a trip that is not theirs
  const trip = await Trip.findById(owned._id).select("+expenses days travelers budget").lean();
  return { owned, trip };
}

const answer = (trip, items) => ({ items, summary: summarizeExpenses(trip, items) });

export async function getExpenses(userId, tripId) {
  const { trip } = await load(userId, tripId, "view");
  return answer(trip, (trip.expenses ?? []).map(toItem));
}

/** Replaces the whole list with what the person sent (already validated). */
export async function saveExpenses(userId, tripId, items) {
  const { owned, trip } = await load(userId, tripId);
  const clean = items.map(toItem);

  await Trip.updateOne({ _id: owned._id, user: owned.user }, { $set: { expenses: clean } }, { timestamps: false });
  return answer(trip, clean);
}
