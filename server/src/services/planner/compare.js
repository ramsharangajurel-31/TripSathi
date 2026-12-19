
// ==========================================================================
// TripSathi planner – itinerary comparison
//
// Compares two trips on cost, duration, activities, travel intensity and
// destinations. Costs come from getTripCosts(), so they always match every
// other number. The result holds NUMBERS and ids (the UI formats dates and
// currency itself) plus plain-language summary sentences.
//
// DERIVED "TRAVEL INTENSITY" (a simple rule, shown to users):
//   activities per day = planned activities / trip days
//   up to 1.25 -> Relaxed, up to 2.25 -> Balanced, above -> Packed
//
// "Hardest activity" is the highest difficulty among catalog activities
// in the plan. Custom activities have no rating and are ignored.
// ==========================================================================

import {
  getActivityCount,
  getDayActivities,
  getHeadcount,
  getTripCosts,
} from "./costs.js";

import { getDurationDays } from "./dates.js";
import { formatCurrency } from "./format.js";
import { DEFAULT_PREFERENCES, INTENSITY_OPTIONS } from "./options.js";
import { scoreTrip, summarizeScore } from "./scoring/index.js";
import { PACE_BALANCED_MAX, PACE_RELAXED_MAX } from "./scoring/constants.js";

import {
  formatTravelTime,
  getStartDestinationId,
  getTripRoute,
} from "./route.js";

// ==========================================================================
// CONSTANTS
// ==========================================================================

// The pace thresholds live in scoring/constants.js, so every tool uses the same ones.
export { PACE_BALANCED_MAX, PACE_RELAXED_MAX };

export const INTENSITY_RULE_TEXT =
  `Travel intensity is worked out from activities per day: up to ${PACE_RELAXED_MAX} is Relaxed, up to ${PACE_BALANCED_MAX} is Balanced, above that is Packed. Hardest activity is the highest difficulty among catalog activities in the plan.`;

// ==========================================================================
// HELPER FUNCTIONS
// ==========================================================================

const rankOf = (id) =>
  INTENSITY_OPTIONS.find((item) => item.id === id)?.rank ?? -1;

function getPaceLabel(perDay) {
  if (perDay <= PACE_RELAXED_MAX) return "Relaxed";

  if (perDay <= PACE_BALANCED_MAX) return "Balanced";

  return "Packed";
}

function getHardestIntensity(catalog, trip) {
  let hardest = -1;

  for (const day of trip.days || []) {
    for (const item of getDayActivities(day)) {
      const activity = item.activityId
        ? catalog.getActivity(item.activityId)
        : null;

      if (activity) {
        hardest = Math.max(
          hardest,
          rankOf(activity.intensity)
        );
      }
    }
  }

  if (hardest === -1) return null;

  return INTENSITY_OPTIONS.find(
    (item) => item.rank === hardest
  ).label;
}

// ==========================================================================
// TRIP METRICS
// ==========================================================================

/**
 * Everything the comparison needs to know about one trip.
 */
export function getTripMetrics(catalog, trip) {
  const costs = getTripCosts(trip);

  const duration = getDurationDays(
    trip.departureDate,
    trip.returnDate
  );

  const planDays = (trip.days || []).length || duration;

  const activityCount = getActivityCount(trip);

  const perDay = activityCount / planDays;

  const transport =
    trip.preferences?.transport ||
    DEFAULT_PREFERENCES.transport;

  const route = getTripRoute(
    catalog,
    getStartDestinationId(trip.startingLocation, catalog),
    trip.destinationIds || [],
    transport
  );

  return {
    title: trip.title,

    destinations: (trip.destinationIds || []).map(
      (id) => catalog.getPlaceName(id)
    ),

    departureDate: trip.departureDate,
    returnDate: trip.returnDate,

    duration,

    headcount: getHeadcount(trip),

    budgetCategory: trip.budget?.category ?? null,

    accommodation: trip.preferences?.accommodation ?? null,

    transport: trip.preferences?.transport ?? null,

    costs,

    activityCount,

    activitiesPerDay: Math.round(perDay * 100) / 100,

    paceLabel: getPaceLabel(perDay),

    hardest: getHardestIntensity(catalog, trip),

    travelHours: route.totalHours,
  };
}

// ==========================================================================
// COMPARISON HELPER
// ==========================================================================

// Returns "a" or "b" for the trip with the smaller or larger value.
// Returns null when both values are equal.

function pick(valueA, valueB, lowerIsBetter) {
  if (valueA === valueB) return null;

  const aWins = lowerIsBetter
    ? valueA < valueB
    : valueA > valueB;

  return aWins ? "a" : "b";
}

// ==========================================================================
// MAIN COMPARISON FUNCTION
// ==========================================================================

/**
 * Compares two trips.
 *
 * Returns:
 *
 * {
 *   a, b:
 *     Metrics of each trip.
 *
 *   better:
 *     {
 *       total,
 *       perPerson,
 *       transport,
 *       accommodation,
 *       food,
 *       activities,
 *       remaining
 *     }
 *
 *   insights:
 *     Plain-language comparison sentences.
 * }
 */

export function compareTrips(catalog, tripA, tripB, request = {}) {
  const a = getTripMetrics(catalog, tripA);

  const b = getTripMetrics(catalog, tripB);

  const better = {
    total: pick(
      a.costs.total,
      b.costs.total,
      true
    ),

    perPerson: pick(
      a.costs.perPerson,
      b.costs.perPerson,
      true
    ),

    transport: pick(
      a.costs.transport,
      b.costs.transport,
      true
    ),

    accommodation: pick(
      a.costs.accommodation,
      b.costs.accommodation,
      true
    ),

    food: pick(
      a.costs.food,
      b.costs.food,
      true
    ),

    activities: pick(
      a.costs.activities,
      b.costs.activities,
      true
    ),

    remaining: pick(
      a.costs.remaining,
      b.costs.remaining,
      false
    ),
  };

  const scoreA = summarizeScore(scoreTrip(catalog, tripA, request));
  const scoreB = summarizeScore(scoreTrip(catalog, tripB, request));

  return {
    a: { ...a, fit: scoreA },
    b: { ...b, fit: scoreB },
    better,
    // Which trip fits the traveller's priority better (shared score; see scoring/).
    betterFit: pick(scoreA.score, scoreB.score, false),
    insights: getInsights(a, b, better),
  };
}

// ==========================================================================
// PLAIN-LANGUAGE COMPARISON INSIGHTS
// ==========================================================================

function getInsights(a, b, better) {
  const insights = [];

  const byKey = { a, b };

  const nameOf = (metrics) => `"${metrics.title}"`;

  const pluralDays = (count) =>
    `${count} ${count === 1 ? "day" : "days"}`;

  // ------------------------------------------------------------------------
  // 1. COST COMPARISON
  // ------------------------------------------------------------------------

  if (better.total) {
    const cheaper = byKey[better.total];

    const dearer = byKey[
      better.total === "a" ? "b" : "a"
    ];

    const totalGap = formatCurrency(
      dearer.costs.total - cheaper.costs.total
    );

    // Same trip is cheaper in total and per person.
    if (better.perPerson === better.total) {
      const personGap = formatCurrency(
        dearer.costs.perPerson -
        cheaper.costs.perPerson
      );

      insights.push(
        `${nameOf(cheaper)} costs ${totalGap} less in total and ${personGap} less per person.`
      );
    }

    // Different trips are cheaper in total and per person.
    // Explain the difference in group sizes.
    else if (better.perPerson) {
      const cheaperPerPerson = byKey[better.perPerson];

      insights.push(
        `${nameOf(cheaper)} costs less in total, but ${nameOf(cheaperPerPerson)} costs less per person, because the groups are different sizes.`
      );
    }

    // Total costs differ, but per-person costs are equal.
    else {
      insights.push(
        `${nameOf(cheaper)} costs ${totalGap} less in total, with the same cost per person.`
      );
    }
  } else {
    insights.push(
      "Both trips have the same estimated total cost."
    );
  }

  // ------------------------------------------------------------------------
  // 2. DURATION COMPARISON
  // ------------------------------------------------------------------------

  if (a.duration !== b.duration) {
    const longer = a.duration > b.duration ? a : b;

    const gap = Math.abs(a.duration - b.duration);

    insights.push(
      `${nameOf(longer)} is ${pluralDays(gap)} longer.`
    );
  }

  // ------------------------------------------------------------------------
  // 3. BUDGET COMPARISON
  // ------------------------------------------------------------------------

  if (a.costs.isOverBudget !== b.costs.isOverBudget) {
    const over = a.costs.isOverBudget ? a : b;

    const within = over === a ? b : a;

    insights.push(
      `${nameOf(over)} is over its budget by ${formatCurrency(over.costs.overBy)}, while ${nameOf(within)} is within its budget.`
    );
  } else if (
    a.costs.isOverBudget &&
    b.costs.isOverBudget
  ) {
    insights.push(
      "Both trips are estimated to cost more than their budgets."
    );
  }

  // ------------------------------------------------------------------------
  // 4. ACTIVITIES COMPARISON
  // ------------------------------------------------------------------------

  if (a.activityCount !== b.activityCount) {
    const busier =
      a.activityCount > b.activityCount ? a : b;

    const gap = Math.abs(
      a.activityCount - b.activityCount
    );

    insights.push(
      `${nameOf(busier)} has ${gap} more planned ${gap === 1 ? "activity" : "activities"}.`
    );
  }

  // ------------------------------------------------------------------------
  // 5. TRAVEL TIME COMPARISON
  // ------------------------------------------------------------------------

  const hoursGap =
    Math.round(
      Math.abs(a.travelHours - b.travelHours) * 10
    ) / 10;

  // Only show the difference when it is noticeable.
  if (hoursGap >= 1) {
    const longerTravel =
      a.travelHours > b.travelHours ? a : b;

    insights.push(
      `${nameOf(longerTravel)} involves about ${formatTravelTime(hoursGap)} more travel between cities.`
    );
  }

  return insights;
}
