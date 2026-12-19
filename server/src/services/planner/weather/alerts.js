// The in-app weather alert for one trip. Pure.
//
// An alert is made when a day within the next ALERT_WITHIN_DAYS days is rated
// "poor" AND has at least one outdoor (weather-sensitive) activity planned.

import { addDays } from "../dates.js";
import { getDayActivities } from "../costs.js";
import { ALERT_WITHIN_DAYS } from "./constants.js";
import { isWeatherSensitive } from "./rules.js";

const formatDate = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * ratings: the `days` of buildWeatherPlan. Returns { key, title, message } or null.
 * The key changes when the set of affected days changes, so the same warning is
 * not repeated but a new one is.
 */
export function weatherAlertFor(trip, ratings, today, tripId = trip._id) {
  const lastDate = addDays(today, ALERT_WITHIN_DAYS);

  const affected = ratings.filter((rating) => {
    if (rating.rating !== "poor" || rating.date < today || rating.date > lastDate) return false;
    const day = (trip.days || []).find((entry) => entry.dayNumber === rating.dayNumber);
    return getDayActivities(day).some((item) => isWeatherSensitive(item.category));
  });
  if (affected.length === 0) return null;

  const first = affected[0];
  const more = affected.length > 1 ? ` and ${affected.length - 1} more ${affected.length === 2 ? "day" : "days"}` : "";
  const reason = (first.reasons[0] ?? "Poor weather is forecast.").replace(/\.$/, "");

  return {
    key: `weather:${tripId}:${first.date}:${affected.at(-1).date}:${affected.length}`,
    title: "Weather may affect your outdoor plans",
    message: `Day ${first.dayNumber} (${formatDate(first.date)})${more}: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}. Open the trip to see suggested changes.`,
  };
}
