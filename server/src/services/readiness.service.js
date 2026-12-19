// Reads the facts about one trip and hands them to the pure readiness rules.
// Only the owner can use it. Nothing here changes the plan.

import { Trip } from "../models/index.js";
import { badRequest } from "../utils/httpError.js";
import { buildCalendar } from "./readiness.calendar.js";
import { loadCatalog } from "./planner/catalogLoader.js";
import { getTripCosts } from "./planner/costs.js";
import { diffInDays, todayISO } from "./planner/dates.js";
import { getFeasibility } from "./planner/feasibility.js";
import { buildWeatherPlan } from "./planner/weather/replan.js";
import { CONFIRMATION_KEYS, buildReadiness } from "./readiness.js";
import { findTripFor } from "./tripStore.service.js";
import { gatherForecasts } from "./weather/tripForecasts.js";
import { logger } from "../utils/logger.js";

const FORECAST_WINDOW_DAYS = 15; // today .. today + 15 (see the weather module)

async function loadFacts(userId, tripId) {
  const owned = await findTripFor(userId, tripId, "view"); // 404 for a trip that is not theirs
  const extra = await Trip.findById(owned._id).select("+checklist +expenses +readinessConfirmed").lean();
  return { trip: owned.toObject(), extra };
}

/** Weather ratings for the forecast window, or null when there is none or it failed. */
async function weatherFor(trip, catalog, today, { now, fetcher }) {
  const daysAway = diffInDays(today, trip.departureDate);
  if (daysAway > FORECAST_WINDOW_DAYS || trip.returnDate < today) return null;

  try {
    const plan = buildWeatherPlan(catalog, trip, await gatherForecasts(trip, { now, fetcher }));
    return { days: plan.days.map((day) => ({ date: day.date, rating: day.rating })) };
  } catch (error) {
    logger.warn({ err: error }, "Readiness: weather unavailable");
    return null;
  }
}

export async function getTripReadiness(userId, tripId, { now = Date.now(), fetcher } = {}) {
  const { trip, extra } = await loadFacts(userId, tripId);
  const catalog = await loadCatalog();
  const today = todayISO(now);

  return buildReadiness({
    trip,
    today,
    costs: getTripCosts(trip),
    feasibility: getFeasibility(catalog, trip),
    checklist: extra?.checklist,
    expenses: extra?.expenses,
    confirmed: extra?.readinessConfirmed ?? [],
    weather: await weatherFor(trip, catalog, today, { now, fetcher }),
  });
}

/** Replaces the list of things the traveller says are done. Not part of the plan: no new version. */
export async function saveConfirmations(userId, tripId, keys) {
  const owned = await findTripFor(userId, tripId, "edit");
  const unique = [...new Set(keys)];
  if (unique.some((key) => !CONFIRMATION_KEYS.includes(key))) throw badRequest("Unknown confirmation.");

  await Trip.updateOne({ _id: owned._id, user: owned.user }, { $set: { readinessConfirmed: unique } }, { timestamps: false });
  return getTripReadiness(userId, tripId);
}

/** The trip as an .ics file: { fileName, text }. */
export async function exportCalendar(userId, tripId) {
  const owned = await findTripFor(userId, tripId, "view");
  const catalog = await loadCatalog();
  return buildCalendar(owned.toObject(), catalog);
}
