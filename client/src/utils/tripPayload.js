// Translates between what the screens hold and what the server accepts.

import { ACTIVITY_SLOTS } from "../data/activities";

/** Wizard answers -> the body of POST /api/trips (and /trips/preview). */
export function toTripBody(values) {
  const preferences = values.preferences || {};

  return {
    startingLocation: values.startingLocation,
    destinationIds: values.destinationIds,
    departureDate: values.departureDate,
    returnDate: values.returnDate,
    adults: Number(values.adults),
    children: Number(values.children) || 0,
    budgetTotal: Number(values.budgetTotal),
    budgetCategory: values.budgetCategory,
    interests: values.interests,
    preferences: {
      accommodation: preferences.accommodation,
      transport: preferences.transport,
      intensity: preferences.intensity,
      pace: preferences.pace,
      special: preferences.special || "",
    },
    description: (values.description || "").trim(),
    notes: (values.notes || "").trim(),
  };
}

const toEditItem = (item, knownIds) => ({
  // An activity the server has never seen gets its id from the server.
  ...(knownIds.has(item.id) ? { id: item.id } : {}),
  activityId: item.activityId ?? null,
  name: item.name,
  category: item.category,
  ...(item.durationHours !== undefined ? { durationHours: item.durationHours } : {}),
  costPerPerson: item.costPerPerson,
  notes: item.notes || "",
});

const slotsOf = (day) =>
  Object.fromEntries(ACTIVITY_SLOTS.map(({ id }) => [id, day.slots?.[id] || []]));

/**
 * Compares a trip with its edited copy and returns the body of
 * PATCH /api/trips/:id containing ONLY what changed (plus baseVersion), or
 * null when nothing changed. The edited copy comes from the pure edit
 * functions in tripEditUtils.js.
 */
export function buildEditBody(before, after) {
  const body = { baseVersion: before.version };

  if (after.title !== before.title) body.title = after.title;
  if (after.departureDate !== before.departureDate) body.departureDate = after.departureDate;
  if (after.travelers.adults !== before.travelers.adults) body.adults = after.travelers.adults;
  if ((after.travelers.children || 0) !== (before.travelers.children || 0)) {
    body.children = after.travelers.children || 0;
  }
  if (after.budget.total !== before.budget.total) body.budgetTotal = after.budget.total;
  if ((after.notes || "") !== (before.notes || "")) body.notes = after.notes || "";

  const knownIds = new Set(
    before.days.flatMap((day) =>
      ACTIVITY_SLOTS.flatMap(({ id }) => (day.slots?.[id] || []).map((item) => item.id))
    )
  );

  const changedDays = before.days.map((day, index) => {
    const next = after.days[index];
    const same =
      (day.notes || "") === (next.notes || "") &&
      JSON.stringify(slotsOf(day)) === JSON.stringify(slotsOf(next));

    if (same) return { id: day.id };

    return {
      id: day.id,
      notes: next.notes || "",
      slots: Object.fromEntries(
        ACTIVITY_SLOTS.map(({ id }) => [
          id,
          (next.slots?.[id] || []).map((item) => toEditItem(item, knownIds)),
        ])
      ),
    };
  });

  if (changedDays.some((day) => Object.keys(day).length > 1)) body.days = changedDays;

  return Object.keys(body).length > 1 ? body : null;
}

/** A what-if scenario -> the body of POST /api/trips/:id/simulate(/save). */
export function toScenarioBody(scenario) {
  return {
    budgetTotal: Number(scenario.budgetTotal),
    days: Number(scenario.days),
    adults: Number(scenario.adults),
    children: Number(scenario.children),
    accommodation: scenario.accommodation,
    transport: scenario.transport,
    intensity: scenario.intensity,
    pace: scenario.pace,
    excluded: scenario.excluded || [],
    departureDate: scenario.departureDate,
    destinationIds: scenario.destinationIds,
  };
}