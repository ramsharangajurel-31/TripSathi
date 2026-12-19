// Creates reminder notifications. There is no timer: it runs when a person's
// notifications are read (the app does that every minute while it is open), so
// a reminder appears the next time they open the app on the right day.
//
// Each reminder is sent once per trip. "Sent" is remembered on the trip itself,
// so deleting the notification does not bring it back. Only the owner's trips
// are looked at.

import { Trip } from "../models/index.js";
import { logger } from "../utils/logger.js";
import { addDays, todayISO } from "./planner/dates.js";
import { createNotification } from "./notifications.service.js";
import { loadCatalog } from "./planner/catalogLoader.js";
import { getTripCosts } from "./planner/costs.js";
import { diffInDays } from "./planner/dates.js";
import { getFeasibility } from "./planner/feasibility.js";
import { buildReadiness } from "./readiness.js";
import { dueReminders } from "./reminders.js";

const MIN_GAP_MS = 5 * 60 * 1000;
const lastRun = new Map(); // userId -> time of the last check (this server process)

export const resetReminderThrottle = () => lastRun.clear();

/** Checks the person's trips and creates the reminders that are due. Never throws. */
export async function sendDueReminders(userId, { now = Date.now(), force = false } = {}) {
  const id = String(userId);
  if (!force && now - (lastRun.get(id) ?? 0) < MIN_GAP_MS) return 0;
  lastRun.set(id, now);

  try {
    const today = todayISO(now);
    const trips = await Trip.find({ user: userId, returnDate: { $gte: addDays(today, -30) } })
      .select("+checklist +expenses +remindersSent +readinessConfirmed title departureDate returnDate budget days travelers interests startingLocation destinationIds preferences")
      .lean();

    let created = 0;

    for (const trip of trips) {
      const already = new Set(trip.remindersSent ?? []);

      // Only worked out close to leaving, and only if it has not been sent: it needs the catalog.
      const daysAway = diffInDays(today, trip.departureDate);
      if (daysAway >= 0 && daysAway <= 3 && !already.has("readiness-3")) {
        try {
          trip.readinessStatus = buildReadiness({
            trip,
            today,
            costs: getTripCosts(trip),
            feasibility: getFeasibility(await loadCatalog(), trip),
            checklist: trip.checklist,
            expenses: trip.expenses,
            confirmed: trip.readinessConfirmed ?? [],
          }).status;
        } catch (error) {
          logger.warn({ err: error }, "Could not work out readiness for a reminder");
        }
      }

      for (const reminder of dueReminders(trip, today)) {
        if (already.has(reminder.key)) continue;

        // Claim it first: only one request can add the key, so a reminder is never sent twice.
        const claimed = await Trip.updateOne(
          { _id: trip._id, user: userId, remindersSent: { $ne: reminder.key } },
          { $addToSet: { remindersSent: reminder.key } },
          { timestamps: false }
        );
        if (claimed.modifiedCount !== 1) continue;

        await createNotification(userId, { type: reminder.type, title: reminder.title, message: reminder.message, trip: trip._id });
        created += 1;
      }
    }
    return created;
  } catch (error) {
    logger.error({ err: error }, "Could not create reminders");
    return 0;
  }
}
