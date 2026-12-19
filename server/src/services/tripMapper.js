/**
 * Turns the planner's output into the fields of a stored trip. Only the
 * plan's own fields are copied: anything else (such as the derived
 * "generationNotes" strings) is left out, because the model rebuilds it.
 *
 *   origin: "planner" for a trip made from requirements,
 *           "what-if" for one saved from a simulation
 */
export function planToTripData(userId, plan, { origin = "planner" } = {}) {
  return {
    user: userId,
    title: plan.title,
    destinationIds: plan.destinationIds,
    startingLocation: plan.startingLocation,
    departureDate: plan.departureDate,
    returnDate: plan.returnDate,
    travelers: plan.travelers,
    budget: plan.budget,
    interests: plan.interests,
    preferences: plan.preferences,
    description: plan.description,
    notes: plan.notes,
    days: plan.days,
    parkFees: plan.parkFees ?? [],
    warnings: plan.warnings ?? [],
    generationMetadata: plan.generationMetadata,
    origin,
  };
}