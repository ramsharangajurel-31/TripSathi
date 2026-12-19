// ==========================================================================
// TripSathi planner – scoring constants
//
// Every threshold used to judge a plan lives in this file, so a rule can be
// found, tested and changed in one place. All values are fixed rules over
// SAMPLE ESTIMATES, not measurements.
// ==========================================================================

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

// Activities per day: up to RELAXED_MAX is Relaxed, up to BALANCED_MAX is Balanced.
export const PACE_RELAXED_MAX = 1.25;
export const PACE_BALANCED_MAX = 2.25;

export const THRESHOLDS = deepFreeze({
  // Budget: a plan at or under comfortRatio of the budget scores 1; the score
  // falls in a straight line to 0 at the full budget. Over budget is infeasible.
  budget: { comfortRatio: 0.9 },

  // Travel time as a share of the usable hours in the trip
  // (days x usableHoursPerDay). The score is 1 with no travel and 0 at zeroAt.
  // At or above hardAt there is no time left for activities (infeasible);
  // above softAt the plan is less suitable.
  travel: { usableHoursPerDay: 12, softAt: 0.4, zeroAt: 0.6, hardAt: 0.8 },

  // A single leg longer than this is tiring for a relaxed pace.
  longLegHours: 8,

  // Share of the requested interests that the plan's activities cover.
  interest: { softBelow: 0.5 },

  // How far the activities per day may differ from the traveller's pace
  // before the pace score reaches 0.
  pace: { zeroAtDifference: 2 },
});

// Preset weights. Starting points: they are tuned on sample trips (see
// tests/fixtures), not proven. A component that does not apply to a plan is
// left out of the sum, so these never need to add up to 1.
export const PRESETS = deepFreeze({
  balanced: { budgetFit: 0.25, timeEfficiency: 0.2, interestMatch: 0.25, comfortFit: 0.25, seasonFit: 0.1, riskPenalty: 0.15, dataQuality: 0.05 },
  budget: { budgetFit: 0.5, timeEfficiency: 0.15, interestMatch: 0.15, comfortFit: 0.15, seasonFit: 0.05, riskPenalty: 0.1, dataQuality: 0.05 },
  comfort: { budgetFit: 0.15, timeEfficiency: 0.25, interestMatch: 0.15, comfortFit: 0.4, seasonFit: 0.1, riskPenalty: 0.2, dataQuality: 0.05 },
  interests: { budgetFit: 0.15, timeEfficiency: 0.15, interestMatch: 0.5, comfortFit: 0.15, seasonFit: 0.05, riskPenalty: 0.1, dataQuality: 0.05 },
  time: { budgetFit: 0.15, timeEfficiency: 0.5, interestMatch: 0.1, comfortFit: 0.2, seasonFit: 0.05, riskPenalty: 0.1, dataQuality: 0.05 },
});

export const DEFAULT_PRIORITY = "balanced";

/** The presets a traveller may choose (the "time" preset is internal). */
export const TRAVELLER_PRIORITIES = Object.freeze(["balanced", "budget", "comfort", "interests"]);

export const PRIORITY_LABELS = Object.freeze({
  balanced: "Balanced",
  budget: "Lowest cost",
  comfort: "Comfort",
  interests: "My interests",
  time: "Least travel time",
});

export const CLASSIFICATIONS = Object.freeze(["feasible", "less-suitable", "infeasible"]);
