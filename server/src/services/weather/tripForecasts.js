// Collects the forecast for each destination of a trip, for the days that fall
// inside the next 16 days. Days further ahead get no forecast (typical weather
// is NOT a forecast, so it is never used for ratings or proposals).
//
// Result: { [destinationSlug]: { status, days?, summary?, message? } } where status is
//   "forecast"      at least one trip day is inside the forecast window
//   "too-far"       all days are further ahead than 16 days
//   "past"          the trip days are all in the past
//   "no-location"   the destination has no known location yet
//   "unavailable"   the weather service did not answer
// "geo:" start places are skipped.

import { logger } from "../../utils/logger.js";
import { addDays, todayISO } from "../planner/dates.js";
import { getDestinationWeather } from "./weather.service.js";

const FORECAST_LAST_OFFSET = 15; // today + 15 is the last forecast day (16 days in all)

const earliest = (a, b) => (a <= b ? a : b);
const latest = (a, b) => (a >= b ? a : b);

export function datesByDestination(trip) {
  const map = new Map();
  for (const day of trip.days || []) {
    if (!day.destinationId || /^geo:/.test(day.destinationId)) continue;
    const date = addDays(trip.departureDate, day.dayNumber - 1);
    if (!map.has(day.destinationId)) map.set(day.destinationId, []);
    map.get(day.destinationId).push(date);
  }
  return map;
}

export async function gatherForecasts(trip, { now = Date.now(), fetcher = getDestinationWeather } = {}) {
  const today = todayISO(now);
  const last = addDays(today, FORECAST_LAST_OFFSET);
  const result = {};

  await Promise.all(
    [...datesByDestination(trip)].map(async ([slug, dates]) => {
      const first = dates.reduce(earliest);
      const final = dates.reduce(latest);

      if (final < today) return void (result[slug] = { status: "past" });
      if (first > last) return void (result[slug] = { status: "too-far" });

      const from = latest(first, today);
      const to = earliest(final, last);

      try {
        const weather = await fetcher(slug, { from, to }, { now });
        result[slug] = { status: "forecast", days: weather.days, summary: weather.summary };
      } catch (error) {
        if (error?.code === "NO_LOCATION") {
          result[slug] = { status: "no-location", message: "This destination has no known location yet." };
        } else {
          logger.warn({ err: error, slug }, "Weather forecast not available for a trip");
          result[slug] = { status: "unavailable", message: "The weather service could not be reached." };
        }
      }
    })
  );
  return result;
}
