// ==========================================================================
// What the scoring needs to know about one trip. Pure: reads the trip and the
// catalog, never the database. Costs come from getTripCosts, so every score
// uses the same numbers as every other part of the planner.
// ==========================================================================

import { getActivityCount, getDayActivities, getTripCosts } from "../costs.js";
import { getDurationDays } from "../dates.js";
import { DEFAULT_PREFERENCES, INTENSITY_OPTIONS, PACE_OPTIONS } from "../options.js";
import { assessTrip } from "../risk/assess.js";
import { parseSeasonMonths, monthOfDay } from "../risk/seasons.js";
import { getStartDestinationId, getTripRoute } from "../route.js";

const rankOf = (id) => INTENSITY_OPTIONS.find((item) => item.id === id)?.rank ?? -1;

function planActivities(catalog, trip) {
  const found = [];
  for (const day of trip.days || []) {
    for (const item of getDayActivities(day)) {
      const activity = item.activityId ? catalog.getActivity(item.activityId) : null;
      if (activity) found.push(activity);
    }
  }
  return found;
}

/** Counts the inputs a plan rests on, and how many of them a person has verified. */
function countInputs(catalog, trip, route, activities) {
  const items = [];
  const add = (kind, status) => items.push({ kind, verified: status === "verified" });

  for (const slug of trip.destinationIds || []) {
    const destination = catalog.getDestination(slug);
    if (destination) add("destination", destination.verificationStatus);
  }
  for (const activity of activities) add("activity", activity.verificationStatus);
  for (const leg of route.legs) {
    for (const segment of leg.segments || []) add("route", segment.verificationStatus);
  }
  for (const area of trip.parkFees || []) add("park-fee", area.verificationStatus);

  return { total: items.length, verified: items.filter((item) => item.verified).length };
}

export function getScoringMetrics(catalog, trip) {
  const costs = getTripCosts(trip);
  const days = (trip.days || []).length || getDurationDays(trip.departureDate, trip.returnDate);
  const activityCount = getActivityCount(trip);
  const activities = planActivities(catalog, trip);

  const transport = trip.preferences?.transport || DEFAULT_PREFERENCES.transport;
  const route = getTripRoute(
    catalog,
    getStartDestinationId(trip.startingLocation, catalog),
    trip.destinationIds || [],
    transport
  );

  const coveredInterests = new Set(activities.map((activity) => activity.category));
  const wanted = Array.isArray(trip.interests) ? trip.interests : [];
  const pace = PACE_OPTIONS.find((item) => item.id === (trip.preferences?.pace || DEFAULT_PREFERENCES.pace));

  const risk = assessTrip(catalog, trip);

  // Share of the days in destinations with a readable best season that fall inside it.
  let judgedDays = 0;
  let inSeasonDays = 0;
  for (const day of trip.days || []) {
    const season = parseSeasonMonths(catalog.getDestination(day.destinationId)?.bestSeason);
    if (!season) continue;
    judgedDays += 1;
    if (season.has(monthOfDay(trip, day))) inSeasonDays += 1;
  }

  return {
    risk,
    season: { judgedDays, inSeasonDays },
    costs,
    budget: Number(trip.budget?.total) || 0,
    days,
    activityCount,
    activitiesPerDay: days > 0 ? activityCount / days : 0,
    targetPerDay: pace?.activitiesPerDay ?? 2,
    paceId: pace?.id ?? DEFAULT_PREFERENCES.pace,
    travelHours: route.totalHours,
    longestLegHours: route.legs.reduce((max, leg) => Math.max(max, leg.hours || 0), 0),
    wantedInterests: wanted,
    matchedInterests: wanted.filter((interest) => coveredInterests.has(interest)),
    allowedRank: rankOf(trip.preferences?.intensity || DEFAULT_PREFERENCES.intensity),
    hardestRank: activities.reduce((max, activity) => Math.max(max, rankOf(activity.intensity)), -1),
    inputs: countInputs(catalog, trip, route, activities),
  };
}
