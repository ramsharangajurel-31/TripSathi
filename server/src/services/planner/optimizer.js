// ==========================================================================
// TripSathi planner – "best plan for my budget" (rule-based)
//
// Tries every combination of accommodation, transport and pace for a trip with
// the same cost model as the what-if simulator, then picks:
//   best-value   the most comfortable combination that fits the budget
//   cheapest     the lowest total cost
//   closest      the fewest changes to the traveler's choices that still fit
//   best-fit     the plan with the best shared score for the traveller's
//                priority (see scoring/), among plans that are not infeasible
// Nothing is saved. It is a fixed-rule search over sample estimates, not AI.
// ==========================================================================

import { getScenarioDefaults, simulateTrip } from "./whatIf.js";
import { ACCOMMODATION_OPTIONS, PACE_OPTIONS, TRANSPORT_OPTIONS } from "./options.js";
import { formatCurrency } from "./format.js";
import { scoreTrip, summarizeScore } from "./scoring/index.js";

export const OPTIMIZER_DISCLAIMER =
  "Calculated from sample estimates with fixed rules. Comfort is a simple score (better stay, easier transport, more activities). Nothing is saved or booked.";

// Easier transport scores higher. Accommodation and pace use their order in the options.
const TRANSPORT_COMFORT = { "tourist-bus": 0, "private-car": 1.5, flight: 1 };

const labelOf = (list, id) => list.find((item) => item.id === id)?.label ?? id;
const indexOf = (list, id) => Math.max(0, list.findIndex((item) => item.id === id));

const comfort = (scenario) =>
  indexOf(ACCOMMODATION_OPTIONS, scenario.accommodation) * 2 +
  (TRANSPORT_COMFORT[scenario.transport] ?? 0) +
  indexOf(PACE_OPTIONS, scenario.pace);

const FIELDS = [
  { key: "accommodation", name: "Stay", list: ACCOMMODATION_OPTIONS },
  { key: "transport", name: "Transport", list: TRANSPORT_OPTIONS },
  { key: "pace", name: "Pace", list: PACE_OPTIONS },
];

const differences = (a, b) => FIELDS.filter((field) => a[field.key] !== b[field.key]);

function describe(candidate, current) {
  const changes = differences(candidate.scenario, current.scenario).map(
    (field) => `${field.name}: ${labelOf(field.list, current.scenario[field.key])} to ${labelOf(field.list, candidate.scenario[field.key])}`
  );
  return changes;
}

/**
 * @param catalog  planner catalog
 * @param trip     a plain trip object
 * @returns { budget, current, fits, options: [{ id, title, reason, scenario, total, remaining, overBy, savesVsCurrent, changes }] }
 */
export function optimizeTrip(catalog, trip, request = {}) {
  const base = getScenarioDefaults(trip);
  const budget = base.budgetTotal;

  const candidates = [];
  for (const stay of ACCOMMODATION_OPTIONS) {
    for (const transport of TRANSPORT_OPTIONS) {
      for (const pace of PACE_OPTIONS) {
        const scenario = { ...base, accommodation: stay.id, transport: transport.id, pace: pace.id };
        const result = simulateTrip(catalog, trip, scenario);
        if (Object.keys(result.errors).length > 0) continue;
        candidates.push({
          scenario,
          total: result.after.total,
          activities: result.counts?.activitiesAfter ?? 0,
          simulated: result.simulated,
        });
      }
    }
  }

  const current = candidates.find((item) => differences(item.scenario, base).length === 0) ?? {
    scenario: base,
    total: simulateTrip(catalog, trip, base).after.total,
    activities: 0,
    simulated: trip,
  };

  const scored = (item) => (item.simulated ? summarizeScore(scoreTrip(catalog, item.simulated, request)) : null);
  for (const item of candidates) item.fit = scored(item);
  current.fit = current.fit ?? scored(current);

  const fitting = candidates.filter((item) => item.total <= budget);
  const options = [];
  const seen = new Set();
  const add = (id, title, reason, item) => {
    if (!item) return;
    const key = FIELDS.map((field) => item.scenario[field.key]).join("|");
    if (seen.has(key)) return;
    seen.add(key);
    options.push({
      id,
      title,
      reason,
      scenario: Object.fromEntries(FIELDS.map((field) => [field.key, item.scenario[field.key]])),
      total: item.total,
      remaining: budget - item.total,
      overBy: Math.max(0, item.total - budget),
      savesVsCurrent: current.total - item.total,
      changes: describe(item, current),
      ...(item.fit ?? {}),
    });
  };

  const byComfort = [...fitting].sort((a, b) => comfort(b.scenario) - comfort(a.scenario) || b.activities - a.activities || a.total - b.total);
  const cheapest = [...candidates].sort((a, b) => a.total - b.total || comfort(b.scenario) - comfort(a.scenario))[0];
  const closest = [...fitting].sort(
    (a, b) => differences(a.scenario, current.scenario).length - differences(b.scenario, current.scenario).length || comfort(b.scenario) - comfort(a.scenario) || a.total - b.total
  )[0];

  if (fitting.length > 0) {
    const stays = differences(current.scenario, current.scenario).length === 0 && current.total <= budget;
    add(
      "best-value",
      "Most comfortable within your budget",
      stays && byComfort[0] === current
        ? "Your plan already gives the most comfort that fits your budget."
        : `The best stay, transport and pace that still fit ${formatCurrency(budget)}.`,
      byComfort[0]
    );
    if (current.total > budget) {
      add("closest", "Fewest changes to fit your budget", "Keeps as many of your choices as possible.", closest);
    }
  }
  add(
    "cheapest",
    "Lowest cost",
    fitting.length === 0
      ? `Even the cheapest combination is over your budget by ${formatCurrency(Math.max(0, cheapest.total - budget))}. Try fewer days, fewer travelers or a higher budget.`
      : "The cheapest way to do this trip with the same places and dates.",
    cheapest
  );

  // The plan that suits the traveller's priority best. Plans that cannot work
  // (over budget, no time for activities) are never offered here.
  const bestFit = [...candidates]
    .filter((item) => item.fit && item.fit.classification !== "infeasible")
    .sort(
      (a, b) =>
        (a.fit.classification === "feasible" ? 0 : 1) - (b.fit.classification === "feasible" ? 0 : 1) ||
        b.fit.score - a.fit.score ||
        a.total - b.total
    )[0];
  add("best-fit", "Best match for your priority", `Scores highest for "${bestFit?.fit?.priorityLabel ?? "Balanced"}" among the plans that work.`, bestFit);

  return {
    budget,
    current: { scenario: Object.fromEntries(FIELDS.map((field) => [field.key, current.scenario[field.key]])), total: current.total, overBy: Math.max(0, current.total - budget), ...(current.fit ?? {}) },
    fits: current.total <= budget,
    options: options.slice(0, 4),
    disclaimer: OPTIMIZER_DISCLAIMER,
  };
}
