import { addDays, todayISO } from "./planner/dates.js";
import { getDayActivities, getTripCosts } from "./planner/costs.js";
import { loadCatalog } from "./planner/catalogLoader.js";
import { PlanningError, generateTrip } from "./planner/generator.js";

/**
 * Ready-made example trips for the home page. They are NOT stored and are not
 * typed in: each one is planned by the real planner from the live catalog, so
 * the days and costs always match what a visitor would get by planning the same
 * trip. If a destination is hidden (or the planner cannot plan an example), that
 * example is simply left out.
 */
const PREFERENCES = { accommodation: "hotel", transport: "tourist-bus", intensity: "moderate", pace: "balanced" };

export const SAMPLE_TRIPS = [
  {
    id: "pokhara-4-days",
    headline: "Lakes and mountain views",
    requirements: {
      startingLocation: "Kathmandu",
      destinationIds: ["pokhara"],
      adults: 3,
      children: 0,
      budgetTotal: 45000,
      budgetCategory: "budget",
      interests: ["nature", "adventure", "photography"],
      preferences: PREFERENCES,
    },
    days: 4,
  },
  {
    id: "kathmandu-3-days",
    headline: "Temples, squares and old streets",
    requirements: {
      startingLocation: "Pokhara",
      destinationIds: ["kathmandu"],
      adults: 2,
      children: 0,
      budgetTotal: 40000,
      budgetCategory: "standard",
      interests: ["culture", "historical", "religious"],
      preferences: PREFERENCES,
    },
    days: 3,
  },
  {
    id: "chitwan-3-days",
    headline: "A family safari in the jungle",
    requirements: {
      startingLocation: "Kathmandu",
      destinationIds: ["chitwan"],
      adults: 2,
      children: 2,
      budgetTotal: 80000,
      budgetCategory: "standard",
      interests: ["wildlife", "nature"],
      preferences: PREFERENCES,
    },
    days: 3,
  },
];

/** The examples planned from a catalog, as plain data for the browser. */
export function buildSamplePlans(catalog, today = todayISO()) {
  // A month ahead: always a valid future date for the planner.
  const departureDate = addDays(today, 30);

  return SAMPLE_TRIPS.flatMap((sample) => {
    let plan;
    try {
      plan = generateTrip(
        catalog,
        { ...sample.requirements, departureDate, returnDate: addDays(departureDate, sample.days - 1) },
        { today }
      );
    } catch (error) {
      if (error instanceof PlanningError) return [];
      throw error;
    }

    const costs = getTripCosts(plan);
    return [
      {
        id: sample.id,
        title: plan.title,
        headline: sample.headline,
        destinationIds: plan.destinationIds,
        durationDays: sample.days,
        adults: sample.requirements.adults,
        children: sample.requirements.children,
        budget: sample.requirements.budgetTotal,
        budgetCategory: sample.requirements.budgetCategory,
        interests: sample.requirements.interests,
        total: costs.total,
        remaining: costs.remaining,
        perPerson: costs.perPerson,
        withinBudget: costs.total <= sample.requirements.budgetTotal,
        days: plan.days.map((day, index) => ({
          day: index + 1,
          title: day.title,
          activities: getDayActivities(day).map((item) => item.name),
        })),
      },
    ];
  });
}

// The catalog changes rarely, and planning three trips is cheap but not free.
const CACHE_MS = 30 * 60 * 1000;
let cached = null;

export async function getSamplePlans(now = Date.now()) {
  if (cached && now - cached.at < CACHE_MS) return cached.plans;

  const plans = buildSamplePlans(await loadCatalog());
  cached = { at: now, plans };
  return plans;
}

/** For tests: forget the cached examples. */
export const resetSampleCache = () => {
  cached = null;
};
