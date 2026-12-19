// ==========================================================================
// TripSathi planner – what-if simulation (deterministic, rule-based, NO AI)
//
// Given a saved trip and a "scenario" (changed budget, days, travelers,
// preferences, unticked activities), returns the simulated trip and a
// before/after comparison. The saved trip is never modified.
//
// Two ways a scenario is applied:
//   ADJUST  Budget, travelers, accommodation, transport and unticked
//           activities change the existing plan. Manual edits are kept.
//   RE-PLAN Trip length, activity intensity or travel pace change the shape
//           of the plan, so it is rebuilt with generateTrip(). Manual edits
//           are NOT kept.
//
// A simulation never removes anything by itself: if a lower budget makes the
// plan unaffordable it shows "over budget" and the user decides what to drop.
// Costs always come from getTripCosts(). All figures are SAMPLE ESTIMATES and
// results must be labelled "simulated estimates".
// ==========================================================================

import { TIME_SLOTS } from "../../constants.js";
import { getActivityCount, getTripCosts } from "./costs.js";
import { addDays, getDurationDays, parseDate } from "./dates.js";
import { formatCurrency } from "./format.js";
import { PlanningError, generateTrip, getMinimumTripDays } from "./generator.js";
import {
  ACCOMMODATION_OPTIONS,
  DEFAULT_PREFERENCES,
  INTENSITY_OPTIONS,
  PACE_OPTIONS,
  TRANSPORT_OPTIONS,
  TRIP_LIMITS,
} from "./options.js";
import { getRouteLeg, getStartDestinationId } from "./route.js";
import { scoreTrip, summarizeScore } from "./scoring/index.js";

export const WHAT_IF_DISCLAIMER =
  "Simulated estimates calculated from sample data with fixed rules. This is not AI optimisation and nothing is booked or saved.";

// Warnings that depend only on the destinations, so they stay true when a
// plan is adjusted. Everything else (activities removed, budget notes) would
// be stale.
const STATIC_WARNING_CODES = new Set(["REMOTE_PERMITS", "HIGH_ALTITUDE"]);

const MAX_EXCLUDED = 200;

/**
 * Key that identifies an activity across plans. Catalog activities use their
 * catalog id (stable even after a re-plan); custom activities use their own id.
 */
export const itemKey = (item) => item.activityId || item.id;

const clone = (value) => JSON.parse(JSON.stringify(value));

// ---------- Scenario basics ----------

/** The scenario that matches the trip exactly (no changes). */
export function getScenarioDefaults(trip) {
  const preferences = { ...DEFAULT_PREFERENCES, ...(trip.preferences || {}) };

  return {
    budgetTotal: trip.budget?.total || 0,
    days: getDurationDays(trip.departureDate, trip.returnDate),
    adults: trip.travelers?.adults || 1,
    children: trip.travelers?.children || 0,
    accommodation: preferences.accommodation,
    transport: preferences.transport,
    intensity: preferences.intensity,
    pace: preferences.pace,
    excluded: [],
    departureDate: trip.departureDate,
    destinationIds: [...(trip.destinationIds || [])],
  };
}

/** The scenario with any missing date or destination list taken from the trip (older callers send neither). */
const filled = (trip, scenario) => {
  const base = getScenarioDefaults(trip);
  const next = scenario !== null && typeof scenario === "object" && !Array.isArray(scenario) ? scenario : {};
  return { ...next, departureDate: next.departureDate ?? base.departureDate, destinationIds: next.destinationIds ?? base.destinationIds };
};

const sameDestinations = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && [...a].sort().join("|") === [...b].sort().join("|");

/** True when the scenario differs from the trip in any way. */
export function hasChanges(trip, scenario) {
  const base = getScenarioDefaults(trip);
  const next = filled(trip, scenario);

  return (
    next.departureDate !== base.departureDate ||
    !sameDestinations(next.destinationIds, base.destinationIds) ||
    next.budgetTotal !== base.budgetTotal ||
    next.days !== base.days ||
    next.adults !== base.adults ||
    next.children !== base.children ||
    next.accommodation !== base.accommodation ||
    next.transport !== base.transport ||
    next.intensity !== base.intensity ||
    next.pace !== base.pace ||
    (next.excluded ?? []).length > 0
  );
}

/** True when the plan has to be rebuilt (length, places, intensity or pace changed). A new date alone does not. */
export function needsReplan(trip, scenario) {
  const base = getScenarioDefaults(trip);
  scenario = filled(trip, scenario);

  return (
    !sameDestinations(scenario.destinationIds, base.destinationIds) ||
    scenario.days !== base.days ||
    scenario.intensity !== base.intensity ||
    scenario.pace !== base.pace
  );
}

// ---------- Validation ----------

/** Returns { field: message } for invalid scenario values ({} = valid). */
export function validateScenario(trip, scenario, catalog = null) {
  const errors = {};
  const next = filled(trip, scenario);
  const isInt = Number.isInteger;

  if (!isInt(next.budgetTotal) || next.budgetTotal < TRIP_LIMITS.minBudget || next.budgetTotal > TRIP_LIMITS.maxBudget) {
    errors.budgetTotal = `Budget must be a whole number from ${formatCurrency(TRIP_LIMITS.minBudget)} to ${formatCurrency(TRIP_LIMITS.maxBudget)}.`;
  }

  if (typeof next.departureDate !== "string" || parseDate(next.departureDate) === null) {
    errors.departureDate = "Enter a real date (YYYY-MM-DD).";
  }

  const places = next.destinationIds;
  const placesOk =
    Array.isArray(places) &&
    places.length >= 1 &&
    places.length <= TRIP_LIMITS.maxDestinations &&
    places.every((slug) => typeof slug === "string") &&
    new Set(places).size === places.length;
  if (!placesOk) {
    errors.destinationIds = `Choose 1 to ${TRIP_LIMITS.maxDestinations} different places.`;
  } else if (catalog && places.some((slug) => !(trip.destinationIds || []).includes(slug) && !catalog.getDestination(slug))) {
    // Only NEW places are checked here: a place the trip already has is handled when the plan is rebuilt.
    errors.destinationIds = "One of the chosen places is not available.";
  }

  const minDays = getMinimumTripDays(placesOk ? places.length : (trip.destinationIds || []).length);
  if (!isInt(next.days)) {
    errors.days = "Days must be a whole number.";
  } else if (next.days < minDays) {
    errors.days = minDays === 1 ? "A trip needs at least 1 day." : `${minDays} destinations need at least ${minDays} days.`;
  } else if (next.days > TRIP_LIMITS.maxDays) {
    errors.days = `A trip can be at most ${TRIP_LIMITS.maxDays} days long.`;
  }

  if (!isInt(next.adults) || next.adults < TRIP_LIMITS.minAdults || next.adults > TRIP_LIMITS.maxAdults) {
    errors.adults = `Adults must be a whole number from ${TRIP_LIMITS.minAdults} to ${TRIP_LIMITS.maxAdults}.`;
  }
  if (!isInt(next.children) || next.children < 0 || next.children > TRIP_LIMITS.maxChildren) {
    errors.children = `Children must be a whole number from 0 to ${TRIP_LIMITS.maxChildren}.`;
  }

  const choices = {
    accommodation: ACCOMMODATION_OPTIONS,
    transport: TRANSPORT_OPTIONS,
    intensity: INTENSITY_OPTIONS,
    pace: PACE_OPTIONS,
  };
  for (const [field, options] of Object.entries(choices)) {
    if (!options.some((option) => option.id === next[field])) {
      errors[field] = `Choose one of: ${options.map((option) => option.id).join(", ")}.`;
    }
  }

  if (next.excluded !== undefined) {
    const list = next.excluded;
    if (!Array.isArray(list) || list.length > MAX_EXCLUDED || list.some((key) => typeof key !== "string")) {
      errors.excluded = `Excluded activities must be a list of at most ${MAX_EXCLUDED} activity ids.`;
    }
  }

  return errors;
}

// ---------- Adjusting the existing plan ----------

// Re-prices every night with another accommodation type, from the same
// destination stay costs the planner uses.
function repriceAccommodation(catalog, trip, optionId) {
  const option = ACCOMMODATION_OPTIONS.find((item) => item.id === optionId);
  if (!option) return trip;

  const tier = trip.budget?.category || "standard";

  return {
    ...trip,
    days: trip.days.map((day) => {
      if (!day.accommodation) return day;

      const destination = catalog.getDestination(day.destinationId);
      const base = destination?.costPerDay?.[tier]?.stay;
      if (base === undefined) return day;

      return {
        ...day,
        accommodation: {
          label: `${option.label} stay in ${destination.name}`,
          costPerPerson: Math.round(base * option.costFactor),
        },
      };
    }),
  };
}

// The travel legs that land on each day, as the generator places them: the
// leg INTO a destination on its first day, and the return leg on the last day.
export function getLegsByDay(catalog, trip, transportId) {
  const startId = getStartDestinationId(trip.startingLocation, catalog);
  const result = {};

  trip.days.forEach((day, index) => {
    const previous = index === 0 ? null : trip.days[index - 1];
    const isFirstOfBlock = !previous || previous.destinationId !== day.destinationId;
    const isLast = index === trip.days.length - 1;

    result[day.id] = {
      legIn: isFirstOfBlock
        ? getRouteLeg(catalog, previous ? previous.destinationId : startId, day.destinationId, transportId)
        : null,
      legOut: isLast ? getRouteLeg(catalog, day.destinationId, startId, transportId) : null,
    };
  });

  return result;
}

const legCost = (leg) => (leg ? leg.costPerPerson : 0);

// Moves every travel leg from one transport option to another. Applied as a
// DIFFERENCE, so hand-entered costs keep their own baseline.
function repriceTransport(catalog, trip, fromTransport, toTransport) {
  const oldLegs = getLegsByDay(catalog, trip, fromTransport);
  const newLegs = getLegsByDay(catalog, trip, toTransport);

  return {
    ...trip,
    days: trip.days.map((day) => {
      const before = oldLegs[day.id];
      const after = newLegs[day.id];

      const delta =
        legCost(after.legIn) - legCost(before.legIn) + legCost(after.legOut) - legCost(before.legOut);

      const labels = [after.legIn, after.legOut]
        .filter((leg) => leg && leg.segments.length > 0)
        .map((leg) => leg.label);

      if (delta === 0 && labels.length === 0) return day;

      return {
        ...day,
        transport: {
          label: labels.length > 0 ? [...labels, "Local taxis and rickshaws"].join("; ") : day.transport?.label,
          costPerPerson: Math.max(0, (day.transport?.costPerPerson || 0) + delta),
        },
      };
    }),
  };
}

function removeExcluded(trip, excludedKeys) {
  if (excludedKeys.size === 0) return trip;

  return {
    ...trip,
    days: trip.days.map((day) => ({
      ...day,
      slots: Object.fromEntries(
        TIME_SLOTS.map((slot) => [slot, (day.slots?.[slot] || []).filter((item) => !excludedKeys.has(itemKey(item)))])
      ),
    })),
  };
}

// ---------- Re-planning ----------

function replan(catalog, trip, scenario) {
  return generateTrip(
    catalog,
    {
      startingLocation: trip.startingLocation,
      destinationIds: scenario.destinationIds,
      departureDate: scenario.departureDate,
      returnDate: addDays(scenario.departureDate, scenario.days - 1),
      adults: scenario.adults,
      children: scenario.children,
      budgetTotal: scenario.budgetTotal,
      budgetCategory: trip.budget?.category,
      interests: trip.interests,
      preferences: {
        ...trip.preferences,
        accommodation: scenario.accommodation,
        transport: scenario.transport,
        intensity: scenario.intensity,
        pace: scenario.pace,
      },
      description: trip.description,
      notes: trip.notes,
    },
    // A saved trip may already be under way or finished: its dates are not "in the past".
    { fitBudget: false, allowPastDates: true }
  );
}

// ---------- Available activities ----------

const rankOf = (id) => INTENSITY_OPTIONS.find((item) => item.id === id)?.rank ?? 0;

/**
 * Catalog activities at a given intensity level, for the trip's
 * destinations: { total, matching } (matching = fits the trip's interests).
 */
export function getAvailableActivities(catalog, trip, intensityId) {
  const maxRank = rankOf(intensityId);
  const interests = trip.interests || [];

  const pool = catalog.activities.filter(
    (activity) => (trip.destinationIds || []).includes(activity.destination) && rankOf(activity.intensity) <= maxRank
  );

  return {
    total: pool.length,
    matching: pool.filter((activity) => interests.includes(activity.category)).length,
  };
}

// ---------- Main ----------

const COST_KEYS = ["transport", "accommodation", "food", "activities", "parkFees", "misc", "total", "perPerson", "remaining"];
const zeroDeltas = () => Object.fromEntries(COST_KEYS.map((key) => [key, 0]));

function listActivities(trip) {
  return trip.days.flatMap((day) =>
    TIME_SLOTS.flatMap((slot) =>
      (day.slots?.[slot] || []).map((item) => ({
        key: itemKey(item),
        name: item.name,
        dayNumber: day.dayNumber,
        slot,
        costPerPerson: item.costPerPerson || 0,
      }))
    )
  );
}

/**
 * Runs a scenario. Returns
 * {
 *   errors      { field: message }; when not empty nothing was simulated
 *   simulated   the simulated trip (or null)
 *   replanned   true when the plan was rebuilt
 *   changed     true when the scenario differs from the trip
 *   warnings    [string] the UI should show
 *   before, after   getTripCosts() results
 *   deltas      after minus before, for every cost figure
 *   counts      { daysBefore, daysAfter, activitiesBefore, activitiesAfter,
 *                 availableBefore, availableAfter }
 *   activityList  activities of the plan BEFORE unticking, for a checklist:
 *                 [{ key, name, dayNumber, slot, costPerPerson }]
 * }
 */
/**
 * The shared score before and after a scenario, so the screen can show whether
 * a change makes the plan better or worse for the traveller, not only cheaper.
 * null when the scenario is not valid.
 */
export function scoreScenario(catalog, trip, result, request = {}) {
  if (!result.simulated) return null;
  const before = summarizeScore(scoreTrip(catalog, trip, request));
  const after = summarizeScore(scoreTrip(catalog, result.simulated, request));
  return { before, after, scoreChange: Math.round((after.score - before.score) * 10) / 10 };
}

export function simulateTrip(catalog, trip, rawScenario) {
  const scenario = filled(trip, rawScenario);
  const before = getTripCosts(trip);
  const errors = validateScenario(trip, scenario, catalog);

  const empty = {
    errors,
    simulated: null,
    replanned: false,
    changed: hasChanges(trip, scenario),
    warnings: [],
    before,
    after: before,
    deltas: zeroDeltas(),
    counts: null,
    activityList: listActivities(trip),
  };

  if (Object.keys(errors).length > 0) return empty;

  const next = { ...scenario, excluded: scenario.excluded ?? [] };
  const base = getScenarioDefaults(trip);
  const warnings = [];
  const replanned = needsReplan(trip, next);
  let planned;

  if (replanned) {
    try {
      planned = replan(catalog, trip, next);
    } catch (error) {
      if (!(error instanceof PlanningError)) throw error;
      return { ...empty, errors: { general: error.details[0]?.message ?? error.message } };
    }

    warnings.push(
      "Changing trip length, places, activity intensity or pace re-plans the itinerary with the rule-based planner. Activities are chosen again from the catalog."
    );

    const hasManualEdits =
      Boolean(trip.editedAt) ||
      trip.days.some((day) => TIME_SLOTS.some((slot) => (day.slots?.[slot] || []).some((item) => !item.activityId)));
    if (hasManualEdits) {
      warnings.push("This trip has manual edits. A re-planned itinerary does not keep them.");
    }
  } else {
    planned = clone(trip);

    if (next.departureDate !== base.departureDate) {
      planned.departureDate = next.departureDate;
      planned.returnDate = addDays(next.departureDate, next.days - 1);
      warnings.push("A new date does not change the costs here. Season, risk and weather exposure are checked again below.");
    }

    planned.budget = { ...planned.budget, total: next.budgetTotal };
    planned.travelers = { adults: next.adults, children: next.children };
    planned.preferences = {
      ...planned.preferences,
      accommodation: next.accommodation,
      transport: next.transport,
    };

    if (next.accommodation !== base.accommodation) {
      planned = repriceAccommodation(catalog, planned, next.accommodation);
    }
    if (next.transport !== base.transport) {
      planned = repriceTransport(catalog, planned, base.transport, next.transport);
    }

    planned.warnings = (planned.warnings ?? []).filter((warning) => STATIC_WARNING_CODES.has(warning.code));
    planned.generationNotes = planned.warnings.map((warning) => warning.message);
  }

  const activityList = listActivities(planned);
  const simulated = removeExcluded(planned, new Set(next.excluded));
  const after = getTripCosts(simulated);

  return {
    errors: {},
    simulated,
    replanned,
    changed: hasChanges(trip, next),
    warnings,
    before,
    after,
    deltas: Object.fromEntries(COST_KEYS.map((key) => [key, after[key] - before[key]])),
    counts: {
      daysBefore: trip.days.length,
      daysAfter: simulated.days.length,
      activitiesBefore: getActivityCount(trip),
      activitiesAfter: getActivityCount(simulated),
      availableBefore: getAvailableActivities(catalog, trip, base.intensity),
      availableAfter: getAvailableActivities(catalog, { ...trip, destinationIds: next.destinationIds }, next.intensity),
    },
    activityList,
  };
}