// Applies an edit to a trip. Pure functions on plain objects: no database, so
// they are easy to test. The service then re-checks the result with the Trip
// model before saving.

import crypto from "node:crypto";

import { TIME_SLOTS } from "../constants.js";
import { addDays, getDurationDays, parseDate } from "./planner/dates.js";

export class EditError extends Error {
  constructor(details) {
    super("The changes are not valid.");
    this.name = "EditError";
    this.details = details; // [{ field, message }]
  }
}

const newItemId = () => `i-${crypto.randomBytes(6).toString("hex")}`;

/** The parts of a trip that an edit can change, in one fixed shape. */
export function pickEditable(trip) {
  return {
    title: trip.title,
    departureDate: trip.departureDate,
    returnDate: trip.returnDate,
    travelers: { adults: trip.travelers.adults, children: trip.travelers.children ?? 0 },
    budget: { total: trip.budget.total, category: trip.budget.category },
    notes: trip.notes ?? "",
    days: trip.days,
  };
}

const toItem = (item, makeId) => ({
  id: item.id ?? makeId(),
  activityId: item.activityId ?? null,
  name: item.name,
  category: item.category,
  ...(item.durationHours !== undefined ? { durationHours: item.durationHours } : {}),
  costPerPerson: item.costPerPerson,
  notes: item.notes ?? "",
});

/**
 * Returns the edited fields (same shape as pickEditable); never changes the
 * trip it was given.
 *
 * edit: { title?, departureDate?, adults?, children?, budgetTotal?, notes?,
 *         days?: [{ id, notes?, slots?: { morning?, afternoon?, evening? } }] }
 *
 *  - a new departure date MOVES the whole trip: the length stays the same
 *  - "days" must list every existing day, in order, by id. A slot that is
 *    present REPLACES that slot (an empty list clears it); a slot that is
 *    left out stays as it was. Activities without an id get a new one, and
 *    an activity can be moved to another day by giving it the same id there
 *  - nothing else of a day can be changed
 *
 * Throws EditError with every problem it finds.
 */
export function applyEdit(trip, edit, makeId = newItemId) {
  const problems = [];
  const next = pickEditable(trip);

  if (edit.title !== undefined) next.title = edit.title;
  if (edit.notes !== undefined) next.notes = edit.notes;
  if (edit.adults !== undefined) next.travelers.adults = edit.adults;
  if (edit.children !== undefined) next.travelers.children = edit.children;
  if (edit.budgetTotal !== undefined) next.budget.total = edit.budgetTotal;

  if (edit.departureDate !== undefined) {
    if (parseDate(edit.departureDate) === null) {
      problems.push({ field: "departureDate", message: "Enter a real date." });
    } else {
      const length = getDurationDays(trip.departureDate, trip.returnDate);
      next.departureDate = edit.departureDate;
      next.returnDate = addDays(edit.departureDate, length - 1);
    }
  }

  if (edit.days !== undefined) {
    const sameDays =
      edit.days.length === trip.days.length && edit.days.every((day, index) => day.id === trip.days[index].id);

    if (!sameDays) {
      problems.push({
        field: "days",
        message: "Send every day, in order, with its existing id. Days cannot be added or removed here.",
      });
    } else {
      next.days = trip.days.map((day, index) => {
        const change = edit.days[index];
        const slots = { ...day.slots };

        for (const slot of TIME_SLOTS) {
          if (change.slots?.[slot] !== undefined) {
            slots[slot] = change.slots[slot].map((item) => toItem(item, makeId));
          }
        }
        return { ...day, notes: change.notes ?? day.notes, slots };
      });
    }
  }

  if (problems.length > 0) throw new EditError(problems);
  return next;
}