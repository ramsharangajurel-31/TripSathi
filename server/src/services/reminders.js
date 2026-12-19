// Which reminders are due for a person's trips. Pure: no database, so it is
// easy to test. The service decides which of them were already sent.
//
// Reminders:
//  - "starts in 7 / 3 / 1 days" and "starts today": only the one that fits
//    today, so someone who signs in two days before is told "3 days", not
//    "7 days" and "3 days"
//  - the packing list is not finished, 3 days before leaving (only if the
//    person has opened it)
//  - the trip is still "not ready" 3 days or less before leaving
//  - spending is near the budget (90%) or over it (100%)

import { diffInDays } from "./planner/dates.js";

export const DEPARTURE_STEPS = [0, 1, 3, 7];
export const NEAR_BUDGET_PERCENT = 90;

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** The smallest step that is still ahead, or null when the trip is more than a week away. */
export function departureStep(daysAway) {
  if (daysAway < 0) return null;
  return DEPARTURE_STEPS.find((step) => daysAway <= step) ?? null;
}

/**
 * trip: { id, title, departureDate, returnDate, budget: { total },
 *         checklist?: [{ done }], expenses?: [{ amount }] }
 * Returns [{ key, type, title, message }] (keys are unique per trip and reminder).
 */
export function dueReminders(trip, today) {
  const due = [];
  const daysAway = diffInDays(today, trip.departureDate);
  const notOver = trip.returnDate >= today;

  if (notOver) {
    const step = departureStep(daysAway);

    if (step !== null) {
      due.push({
        key: `depart-${step}`,
        type: "reminder",
        title: daysAway === 0 ? `${trip.title} starts today` : `${trip.title} starts in ${plural(daysAway, "day")}`,
        message:
          daysAway === 0
            ? "Have a safe trip. Your itinerary and packing list are in the trip page."
            : "Check your itinerary, your packing list and the weather before you go.",
      });
    }

    const list = Array.isArray(trip.checklist) ? trip.checklist : [];
    const open = list.filter((item) => !item.done).length;
    if (daysAway >= 0 && daysAway <= 3 && list.length > 0 && open > 0) {
      due.push({
        key: "checklist-3",
        type: "reminder",
        title: `Packing list for ${trip.title}`,
        message: `${plural(open, "item")} still to pack or do, out of ${list.length}.`,
      });
    }
  }

  // "Not ready yet" three days or less before leaving. The service works the
  // status out (it needs the catalog) and passes it in as trip.readinessStatus.
  if (notOver && daysAway >= 0 && daysAway <= 3 && trip.readinessStatus === "not-ready") {
    due.push({
      key: "readiness-3",
      type: "reminder",
      title: `${trip.title} is not ready yet`,
      message: "Some things still need attention before you leave. Open the trip and check Trip readiness.",
    });
  }

  const budget = Number(trip.budget?.total) || 0;
  const spent = (trip.expenses ?? []).reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);

  if (budget > 0 && spent > 0) {
    const percent = (spent * 100) / budget;

    if (percent > 100) {
      due.push({
        key: "spend-over",
        type: "budget",
        title: `You are over budget on ${trip.title}`,
        message: "What you have spent is above your budget. Open the trip to see where it went.",
      });
    } else if (percent >= NEAR_BUDGET_PERCENT) {
      due.push({
        key: "spend-near",
        type: "budget",
        title: `Close to your budget on ${trip.title}`,
        message: `You have spent ${Math.round(percent)}% of your budget.`,
      });
    }
  }

  return due;
}
