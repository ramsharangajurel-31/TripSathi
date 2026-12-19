// ==========================================================================
// TripSathi planner – alternative suggestions (rule-based, from data)
//
// For a trip, finds:
//   activities.swaps     cheaper swaps for paid activities
//   activities.explore   more activities that match the traveller's interests
//   destinations         similar places that are cheaper per day or closer to
//                        the starting city
//   accommodation        cheaper stay types, with the saving for this trip
//
// Every suggestion carries a plain-language `reason`. Savings use the same
// cost model as the budget breakdown (getPayingUnits), so they always match.
// Suggestions skip activities that are outside their season for the trip's
// dates. Attraction suggestions are not made here: they are plain listings
// from the database, added by the API layer. All amounts are sample estimates.
// ==========================================================================

import { INTEREST_LABELS } from "../../constants.js";
import { getDayActivities, getPayingUnits } from "./costs.js";
import { addDays, getDurationDays } from "./dates.js";
import { formatCurrency } from "./format.js";
import { ACCOMMODATION_OPTIONS, DEFAULT_PREFERENCES, INTENSITY_OPTIONS } from "./options.js";
import { formatTravelTime, getRouteLeg, getStartDestinationId } from "./route.js";
import { scoreTrip } from "./scoring/index.js";

export const ALTERNATIVES_DISCLAIMER = "Suggestions and savings are calculated from sample estimates.";

const MAX_PER_GROUP = { swaps: 4, explore: 4, destinations: 3, stays: 2 };
const MIN_DAILY_SAVING_RATE = 0.1; // a destination must be 10% cheaper per day...
const MIN_HOURS_SAVED = 1; // ...or at least 1 hour closer
const TRAVEL_HOURS_MARGIN = 2; // and not much farther than the current plan
const TRAVEL_COST_RATIO = 1.5; // nor much dearer to reach

const rankOf = (id) => INTENSITY_OPTIONS.find((item) => item.id === id)?.rank ?? 0;
const labelOf = (id) => INTEREST_LABELS[id] || id;

const average = (numbers) =>
  numbers.length > 0 ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : 0;

const dailyCost = (destination, tier) => {
  const costs = destination?.costPerDay?.[tier];
  return costs ? costs.stay + costs.food + costs.localTransport : 0;
};

const tripActivities = (trip) => (trip.days || []).flatMap(getDayActivities);

// How the shared score changes if `variant` replaces the trip. Positive is better.
// An alternative that would make the plan infeasible is reported as such.
function scoreChange(catalog, trip, variant, request) {
  const before = scoreTrip(catalog, trip, request);
  const after = scoreTrip(catalog, variant, request);
  return {
    scoreChange: Math.round((after.score - before.score) * 10) / 10,
    classification: after.classification,
  };
}

const withActivity = (trip, activityId, replacement) => ({
  ...trip,
  days: (trip.days || []).map((day) => ({
    ...day,
    slots: Object.fromEntries(
      Object.entries(day.slots || {}).map(([slot, items]) => [
        slot,
        (items || []).map((item) =>
          item.activityId === activityId
            ? { ...item, activityId: replacement.id, name: replacement.name, costPerPerson: replacement.costPerPerson }
            : item
        ),
      ])
    ),
  })),
});

// The calendar months (1 to 12) the trip covers.
function tripMonths(trip) {
  const months = new Set();
  const length = getDurationDays(trip.departureDate, trip.returnDate);

  for (let offset = 0; offset < length; offset += 1) {
    const date = addDays(trip.departureDate, offset);
    if (date) months.add(Number(date.slice(5, 7)));
  }
  return months;
}

// An empty season list means "available all year".
const isInSeason = (activity, months) => {
  const season = activity.seasonalAvailability ?? [];
  return season.length === 0 || season.some((month) => months.has(month));
};

// ---------- Activities ----------

function findCheaperSwaps(catalog, trip, units, maxRank, usedIds, months, request) {
  const interests = trip.interests || [];
  const seen = new Set();
  const swaps = [];

  tripActivities(trip).forEach((item) => {
    if (!item.costPerPerson || item.costPerPerson <= 0 || seen.has(item.activityId)) return;
    seen.add(item.activityId);

    const original = item.activityId ? catalog.getActivity(item.activityId) : null;
    if (!original) return; // custom activities have no catalog entry to swap from

    const candidates = catalog
      .getActivitiesByDestination(original.destination)
      .filter(
        (candidate) =>
          !usedIds.has(candidate.id) &&
          rankOf(candidate.intensity) <= maxRank &&
          candidate.costPerPerson < item.costPerPerson &&
          isInSeason(candidate, months)
      );
    if (candidates.length === 0) return;

    // Prefer the same kind of activity, then one matching an interest, then
    // the one closest in value (so we do not just suggest "do nothing").
    const score = (candidate) =>
      (candidate.category === original.category ? 2 : 0) + (interests.includes(candidate.category) ? 1 : 0);

    const best = [...candidates].sort((a, b) => score(b) - score(a) || b.costPerPerson - a.costPerPerson)[0];

    const savingPerPerson = item.costPerPerson - best.costPerPerson;
    const savingTotal = Math.round(savingPerPerson * units);

    swaps.push({
      id: `swap-${item.activityId}-${best.id}`,
      activityId: best.id,
      title: best.name,
      replaces: item.name,
      description: best.description ?? "",
      costPerPerson: best.costPerPerson,
      savingTotal,
      ...scoreChange(catalog, trip, withActivity(trip, item.activityId, best), request),
      reason:
        best.costPerPerson === 0
          ? `Free instead of ${formatCurrency(item.costPerPerson)} per person. Saves about ${formatCurrency(savingTotal)} for your group.`
          : `Costs ${formatCurrency(best.costPerPerson)} instead of ${formatCurrency(item.costPerPerson)} per person. Saves about ${formatCurrency(savingTotal)} for your group.`,
    });
  });

  // Best for the traveller first: biggest score gain, then biggest saving.
  return swaps
    .sort((a, b) => b.scoreChange - a.scoreChange || b.savingTotal - a.savingTotal)
    .slice(0, MAX_PER_GROUP.swaps);
}

function findMoreToExplore(catalog, trip, maxRank, usedIds, months) {
  const interests = trip.interests || [];
  const destinationIds = trip.destinationIds || [];

  return catalog.activities
    .filter(
      (activity) =>
        destinationIds.includes(activity.destination) &&
        !usedIds.has(activity.id) &&
        rankOf(activity.intensity) <= maxRank &&
        interests.includes(activity.category) &&
        isInSeason(activity, months)
    )
    .sort((a, b) => a.costPerPerson - b.costPerPerson || a.name.localeCompare(b.name, "en"))
    .slice(0, MAX_PER_GROUP.explore)
    .map((activity) => ({
      id: `explore-${activity.id}`,
      activityId: activity.id,
      title: activity.name,
      description: activity.description ?? "",
      costPerPerson: activity.costPerPerson,
      reason: `Matches your interest in ${labelOf(activity.category).toLowerCase()} in ${catalog.getPlaceName(
        activity.destination
      )}. ${activity.costPerPerson === 0 ? "Free." : `About ${formatCurrency(activity.costPerPerson)} per person.`}`,
    }));
}

// ---------- Destinations ----------

function findSimilarDestinations(catalog, trip) {
  const tripIds = trip.destinationIds || [];
  const tier = trip.budget?.category || "standard";
  const transport = trip.preferences?.transport || DEFAULT_PREFERENCES.transport;
  const interests = trip.interests || [];
  const startId = getStartDestinationId(trip.startingLocation, catalog);

  if (tripIds.length === 0) return [];

  const tripDestinations = tripIds.map((id) => catalog.getDestination(id)).filter(Boolean);
  const averageDaily = average(tripDestinations.map((item) => dailyCost(item, tier)));

  const tripLegs = tripIds.map((id) => getRouteLeg(catalog, startId, id, transport));
  const averageHours = average(tripLegs.map((leg) => leg.hours));
  const averageLegCost = average(tripLegs.map((leg) => leg.costPerPerson));

  return catalog.destinations
    .filter((candidate) => !tripIds.includes(candidate.slug) && candidate.slug !== startId)
    .map((candidate) => ({
      candidate,
      shared: candidate.interests.filter((id) => interests.includes(id)),
      leg: getRouteLeg(catalog, startId, candidate.slug, transport),
    }))
    .filter(({ shared, leg }) => {
      if (leg.segments.length === 0) return false; // no known route
      if (interests.length > 0 && shared.length === 0) return false;
      if (leg.hours > averageHours + TRAVEL_HOURS_MARGIN) return false;
      return leg.costPerPerson <= averageLegCost * TRAVEL_COST_RATIO;
    })
    .map(({ candidate, shared, leg }) => ({
      candidate,
      shared,
      leg,
      dailySaving: Math.round(averageDaily - dailyCost(candidate, tier)),
      hoursSaved: Math.round((averageHours - leg.hours) * 2) / 2,
    }))
    .filter(
      ({ dailySaving, hoursSaved }) =>
        dailySaving >= averageDaily * MIN_DAILY_SAVING_RATE || hoursSaved >= MIN_HOURS_SAVED
    )
    .sort((a, b) => b.shared.length - a.shared.length || b.hoursSaved - a.hoursSaved || b.dailySaving - a.dailySaving)
    .slice(0, MAX_PER_GROUP.destinations)
    .map(({ candidate, shared, leg, dailySaving, hoursSaved }) => {
      const parts = [];

      if (hoursSaved >= MIN_HOURS_SAVED) {
        parts.push(`about ${formatTravelTime(hoursSaved)} less travel from your starting city`);
      }
      parts.push(
        dailySaving > 0
          ? `about ${formatCurrency(dailySaving)} less per person per day`
          : dailySaving < 0
            ? `about ${formatCurrency(Math.abs(dailySaving))} more per person per day`
            : "a similar daily cost"
      );

      const sentence = parts.join(", ");

      return {
        id: `dest-${candidate.slug}`,
        destinationId: candidate.slug,
        title: candidate.name,
        description: candidate.tagline ?? "",
        interests: shared.map(labelOf),
        travelHours: leg.hours,
        reason: `${sentence[0].toUpperCase()}${sentence.slice(1)}.`,
      };
    });
}

// ---------- Accommodation ----------

const withStay = (catalog, trip, tier, option) => ({
  ...trip,
  days: (trip.days || []).map((day) =>
    day.accommodation
      ? {
          ...day,
          accommodation: {
            ...day.accommodation,
            costPerPerson: Math.round((catalog.getDestination(day.destinationId)?.costPerDay?.[tier]?.stay || 0) * option.costFactor),
          },
        }
      : day
  ),
});

function findCheaperStays(catalog, trip, units, request) {
  const tier = trip.budget?.category || "standard";
  const nights = (trip.days || []).filter((day) => day.accommodation);
  if (nights.length === 0) return [];

  const currentTotal = nights.reduce((sum, day) => sum + day.accommodation.costPerPerson, 0);

  return ACCOMMODATION_OPTIONS.map((option) => {
    const optionTotal = nights.reduce((sum, day) => {
      const base = catalog.getDestination(day.destinationId)?.costPerDay?.[tier]?.stay || 0;
      return sum + Math.round(base * option.costFactor);
    }, 0);

    return { option, savingTotal: Math.round((currentTotal - optionTotal) * units) };
  })
    .filter(({ savingTotal }) => savingTotal > 0)
    .sort((a, b) => b.savingTotal - a.savingTotal)
    .slice(0, MAX_PER_GROUP.stays)
    .map(({ option, savingTotal }) => ({
      id: `stay-${option.id}`,
      accommodation: option.id,
      title: option.label,
      savingTotal,
      ...scoreChange(catalog, trip, withStay(catalog, trip, tier, option), request),
      reason: `Saves about ${formatCurrency(savingTotal)} over ${nights.length} ${
        nights.length === 1 ? "night" : "nights"
      } for your group.`,
    }));
}

// ---------- Main ----------

/**
 * Returns { activities: { swaps[], explore[] }, destinations[], accommodation[] }.
 * Any group can be empty; that is normal, not an error.
 */
export function getAlternatives(catalog, trip, request = {}) {
  const units = getPayingUnits(trip);
  const maxRank = rankOf(trip.preferences?.intensity ?? DEFAULT_PREFERENCES.intensity);
  const usedIds = new Set(tripActivities(trip).map((item) => item.activityId));
  const months = tripMonths(trip);

  return {
    activities: {
      swaps: findCheaperSwaps(catalog, trip, units, maxRank, usedIds, months, request),
      explore: findMoreToExplore(catalog, trip, maxRank, usedIds, months),
    },
    destinations: findSimilarDestinations(catalog, trip),
    accommodation: findCheaperStays(catalog, trip, units, request),
  };
}