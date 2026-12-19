// ==========================================================================
// TripSathi planner – weather-aware replanning (proposals only)
//
// buildWeatherPlan(catalog, trip, forecasts) rates each trip day from the
// forecast and, for outdoor activities on POOR days, proposes either
//   move   to a better day in the same destination that has a free slot, or
//   swap   for an indoor or low-exposure activity from the same destination.
// Nothing is changed here: the proposals are applied (if the traveller wants)
// by applyProposal, which only edits which activities are in which slot. Costs
// are always recomputed by getTripCosts from the new plan.
//
// forecasts: Map or object  destinationSlug -> { status, days[] }
//   status "forecast"      days are real forecast days (see rules.js)
//   anything else          no ratings and no proposals for that destination
// ==========================================================================

import { TIME_SLOTS } from "../../../constants.js";
import { getDayActivities, getPayingUnits } from "../costs.js";
import { addDays } from "../dates.js";
import { DEFAULT_PREFERENCES, INTENSITY_OPTIONS, PACE_OPTIONS } from "../options.js";
import { FORECAST_NOTE, WEATHER_DISCLAIMER } from "./constants.js";
import { isWeatherSensitive, rateDay } from "./rules.js";

const rankOf = (id) => INTENSITY_OPTIONS.find((item) => item.id === id)?.rank ?? 0;
const get = (forecasts, slug) => (forecasts instanceof Map ? forecasts.get(slug) : forecasts?.[slug]);

const dateOf = (trip, day) => addDays(trip.departureDate, day.dayNumber - 1);

function rateTripDays(trip, forecasts) {
  return (trip.days || []).map((day) => {
    const forecast = get(forecasts, day.destinationId);
    const date = dateOf(trip, day);
    const weatherDay = forecast?.status === "forecast" ? forecast.days.find((item) => item.date === date) : null;

    if (!weatherDay) return { dayNumber: day.dayNumber, date, destinationId: day.destinationId, rating: null, reasons: [], weather: null };

    const { rating, reasons } = rateDay(weatherDay);
    return {
      dayNumber: day.dayNumber,
      date,
      destinationId: day.destinationId,
      rating,
      reasons,
      weather: {
        minC: weatherDay.minC,
        maxC: weatherDay.maxC,
        rainMm: weatherDay.rainMm,
        rainChance: weatherDay.rainChance ?? null,
        windGustKph: weatherDay.windGustKph ?? null,
        snowCm: weatherDay.snowCm ?? null,
        summary: weatherDay.summary ?? null,
      },
    };
  });
}

const slotItems = (day) => TIME_SLOTS.flatMap((slot) => (day.slots?.[slot] || []).map((item) => ({ slot, item })));

function proposalsFor(catalog, trip, ratings) {
  const proposals = [];
  const byDay = new Map(ratings.map((entry) => [entry.dayNumber, entry]));
  const capacity = PACE_OPTIONS.find((item) => item.id === (trip.preferences?.pace || DEFAULT_PREFERENCES.pace))?.activitiesPerDay ?? 2;
  const allowedRank = rankOf(trip.preferences?.intensity || DEFAULT_PREFERENCES.intensity);
  const units = getPayingUnits(trip);

  const used = new Set(
    (trip.days || []).flatMap(getDayActivities).map((item) => item.activityId).filter(Boolean)
  );

  for (const day of trip.days || []) {
    const rating = byDay.get(day.dayNumber);
    if (rating?.rating !== "poor") continue;

    for (const { slot, item } of slotItems(day)) {
      if (!isWeatherSensitive(item.category)) continue;

      // ----- Move to a better day in the same destination -----
      const targets = (trip.days || [])
        .filter((other) => other.destinationId === day.destinationId && other.dayNumber !== day.dayNumber)
        .filter((other) => byDay.get(other.dayNumber)?.rating === "good")
        .filter((other) => getDayActivities(other).length < capacity)
        .sort((a, b) => Math.abs(a.dayNumber - day.dayNumber) - Math.abs(b.dayNumber - day.dayNumber) || a.dayNumber - b.dayNumber);

      const target = targets[0];
      if (target) {
        const targetSlot = !(target.slots?.[slot] || []).length ? slot : TIME_SLOTS.find((name) => !(target.slots?.[name] || []).length);
        if (targetSlot) {
          proposals.push({
            id: `move:${day.id}:${item.id}:${target.id}`,
            type: "move",
            dayNumber: day.dayNumber,
            activity: item.name,
            toDayNumber: target.dayNumber,
            slot: targetSlot,
            costChange: 0,
            reason: `${rating.reasons[0] ?? "Poor weather"} Day ${target.dayNumber} looks better (${byDay.get(target.dayNumber).date}).`,
          });
        }
      }

      // ----- Swap for an activity that does not depend on the weather -----
      const options = catalog
        .getActivitiesByDestination(day.destinationId)
        .filter((activity) => !used.has(activity.id) && !isWeatherSensitive(activity.category) && rankOf(activity.intensity) <= allowedRank)
        .sort(
          (a, b) =>
            Math.abs(a.costPerPerson - item.costPerPerson) - Math.abs(b.costPerPerson - item.costPerPerson) ||
            a.name.localeCompare(b.name, "en")
        );
      const replacement = options[0];
      if (replacement) {
        proposals.push({
          id: `swap:${day.id}:${item.id}:${replacement.id}`,
          type: "swap",
          dayNumber: day.dayNumber,
          activity: item.name,
          replacement: replacement.name,
          slot,
          costChange: Math.round((replacement.costPerPerson - item.costPerPerson) * units),
          reason: `${rating.reasons[0] ?? "Poor weather"} ${replacement.name} is less affected by the weather.`,
        });
      }
    }
  }
  return proposals;
}

export function buildWeatherPlan(catalog, trip, forecasts) {
  const ratings = rateTripDays(trip, forecasts);
  const slugs = [...new Set((trip.days || []).map((day) => day.destinationId).filter((slug) => slug && !/^geo:/.test(slug)))];

  const destinations = slugs.map((slug) => {
    const forecast = get(forecasts, slug);
    return {
      destinationId: slug,
      name: catalog.getPlaceName(slug),
      status: forecast?.status ?? "unavailable",
      ...(forecast?.summary ? { summary: forecast.summary } : {}),
      ...(forecast?.message ? { message: forecast.message } : {}),
    };
  });

  return {
    destinations,
    days: ratings,
    proposals: proposalsFor(catalog, trip, ratings),
    notes: [FORECAST_NOTE],
    disclaimer: WEATHER_DISCLAIMER,
  };
}

/**
 * The slot edits for one proposal, in the shape applyEdit expects: an array of
 * { id, slots? } for EVERY day, in order. Only days that change carry slots.
 * Returns null when the plan no longer matches the proposal.
 */
export function proposalToEdit(catalog, trip, proposal) {
  const [type, dayId, itemId] = proposal.id.split(":");
  const days = trip.days || [];
  const day = days.find((entry) => entry.id === dayId);
  const found = day ? slotItems(day).find((entry) => entry.item.id === itemId) : null;
  if (!found) return null;

  const withSlots = new Map();
  const slotsOf = (target) => withSlots.get(target.id) ?? { ...target.slots };

  const without = (slots) => ({ ...slots, [found.slot]: (slots[found.slot] || []).filter((item) => item.id !== itemId) });

  if (type === "move") {
    const target = days.find((entry) => entry.id === proposal.id.split(":")[3]);
    if (!target || target.id === day.id) return null;
    withSlots.set(day.id, without(slotsOf(day)));
    const targetSlots = slotsOf(target);
    withSlots.set(target.id, { ...targetSlots, [proposal.slot]: [...(targetSlots[proposal.slot] || []), found.item] });
  } else if (type === "swap") {
    const activity = catalog.getActivity(proposal.id.split(":").slice(3).join(":"));
    if (!activity) return null;
    const replacement = {
      activityId: activity.id,
      name: activity.name,
      category: activity.category,
      durationHours: activity.durationHours,
      costPerPerson: activity.costPerPerson,
      notes: "",
    };
    const slots = slotsOf(day);
    withSlots.set(day.id, { ...slots, [found.slot]: (slots[found.slot] || []).map((item) => (item.id === itemId ? replacement : item)) });
  } else {
    return null;
  }

  return days.map((entry) => (withSlots.has(entry.id) ? { id: entry.id, slots: withSlots.get(entry.id) } : { id: entry.id }));
}
