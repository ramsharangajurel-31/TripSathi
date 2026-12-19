// Creates weather alert notifications. Like reminders, it has no timer: it runs
// when the person's notifications are read. At most one check per person every
// 15 minutes, and the weather answers are cached, so this adds little load.
// A failure here never affects the notifications list.

import { Trip } from "../../models/index.js";
import { logger } from "../../utils/logger.js";
import { addDays, todayISO } from "../planner/dates.js";
import { loadCatalog } from "../planner/catalogLoader.js";
import { ALERT_WITHIN_DAYS } from "../planner/weather/constants.js";
import { weatherAlertFor } from "../planner/weather/alerts.js";
import { buildWeatherPlan } from "../planner/weather/replan.js";
import { createNotification } from "../notifications.service.js";
import { gatherForecasts } from "./tripForecasts.js";

const MIN_GAP_MS = 15 * 60 * 1000;
const lastRun = new Map();

export const resetWeatherAlertThrottle = () => lastRun.clear();

export async function sendWeatherAlerts(userId, { now = Date.now(), force = false, fetcher } = {}) {
  // Tests never reach the real weather service; they pass their own `fetcher`.
  if (process.env.NODE_ENV === "test" && !fetcher) return 0;

  const id = String(userId);
  if (!force && now - (lastRun.get(id) ?? 0) < MIN_GAP_MS) return 0;
  lastRun.set(id, now);

  try {
    const today = todayISO(now);
    const trips = await Trip.find({
      user: userId,
      departureDate: { $lte: addDays(today, ALERT_WITHIN_DAYS) },
      returnDate: { $gte: today },
    })
      .select("title departureDate returnDate days preferences travelers")
      .limit(10)
      .lean();
    if (trips.length === 0) return 0;

    const catalog = await loadCatalog();
    let created = 0;

    for (const trip of trips) {
      const forecasts = await gatherForecasts(trip, { now, fetcher });
      const alert = weatherAlertFor(trip, buildWeatherPlan(catalog, trip, forecasts).days, today, trip._id);
      if (!alert) continue;

      const made = await createNotification(userId, {
        type: "reminder",
        title: alert.title,
        message: alert.message,
        trip: trip._id,
        dedupeKey: alert.key,
      });
      if (made) created += 1;
    }
    return created;
  } catch (error) {
    logger.error({ err: error }, "Could not create weather alerts");
    return 0;
  }
}
