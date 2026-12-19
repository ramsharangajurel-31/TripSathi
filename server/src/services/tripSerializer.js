import { getActivityCount, getTripCosts, getTripStatus } from "./planner/costs.js";
import { getDurationDays, todayISO } from "./planner/dates.js";
import { getParkFeeLines } from "./planner/parkFees.js";

/**
 * A full trip for the browser: the stored fields, plus values the SERVER
 * calculates. "status" comes from the dates, "costs" from the cost model, so
 * the numbers are the same everywhere.
 */
export function serializeTrip(trip, today = todayISO()) {
  const plain = trip.toObject();

  return {
    ...trip.toJSON(),
    status: getTripStatus(plain, today),
    costs: getTripCosts(plain),
    parkFeeLines: getParkFeeLines(plain),
  };
}

const SUMMARY_FIELDS = [
  "id", "title", "destinationIds", "startingLocation", "departureDate", "returnDate",
  "travelers", "budget", "interests", "origin", "saved", "version",
  "createdAt", "updatedAt", "editedAt",
];

/** A trip for lists: no itinerary, no warnings. */
export function serializeTripSummary(trip, today = todayISO()) {
  const plain = trip.toObject();
  const json = trip.toJSON();

  return {
    ...Object.fromEntries(SUMMARY_FIELDS.filter((key) => key in json).map((key) => [key, json[key]])),
    status: getTripStatus(plain, today),
    costs: getTripCosts(plain),
    durationDays: getDurationDays(plain.departureDate, plain.returnDate),
    activityCount: getActivityCount(plain),
  };
}

/**
 * A plan that is NOT stored (a preview or a simulation) for the browser.
 * Only the plan's own fields are copied, so no internal field (ids, owner,
 * version) can leak from the object it was made from.
 */
export function serializePlan(plan) {
  const warnings = plan.warnings ?? [];

  return {
    title: plan.title,
    destinationIds: plan.destinationIds,
    startingLocation: plan.startingLocation,
    departureDate: plan.departureDate,
    returnDate: plan.returnDate,
    durationDays: getDurationDays(plan.departureDate, plan.returnDate),
    travelers: plan.travelers,
    budget: plan.budget,
    interests: plan.interests,
    preferences: plan.preferences,
    description: plan.description,
    notes: plan.notes,
    days: plan.days,
    parkFees: plan.parkFees ?? [],
    warnings,
    generationNotes: warnings.map((warning) => warning.message),
    generationMetadata: plan.generationMetadata,
    costs: getTripCosts(plan),
    parkFeeLines: getParkFeeLines(plan),
  };
}

/**
 * A trip for someone who only has the share link. Explicit list of what is
 * shown: no owner, no id, no personal notes or description, no checklist.
 */
export function serializeSharedTrip(trip) {
  return {
    title: trip.title,
    destinationIds: trip.destinationIds,
    startingLocation: trip.startingLocation,
    departureDate: trip.departureDate,
    returnDate: trip.returnDate,
    durationDays: getDurationDays(trip.departureDate, trip.returnDate),
    travelers: trip.travelers,
    budget: trip.budget,
    interests: trip.interests,
    days: trip.days,
    costs: getTripCosts(trip),
    generationNotes: [],
  };
}
