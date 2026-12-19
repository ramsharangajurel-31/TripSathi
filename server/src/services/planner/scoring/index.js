// ==========================================================================
// TripSathi planner – scoring
//
// scoreTrip(catalog, trip, request, { weights })  one trip -> class, score, reasons
// classifyTrip(catalog, trip)                     class and violations only
// rankTrips(catalog, trips, request, options)     best first
//
// Deterministic and pure: the same input always gives the same result. No
// database, no network, no AI. The score measures fit to the traveller's
// stated needs on ESTIMATED data; it is not a verified or "best possible"
// answer, and it says so through `dataNotes`.
// ==========================================================================

import { COMPONENTS } from "./components.js";
import { classify, findViolations } from "./constraints.js";
import { CLASSIFICATIONS, DEFAULT_PRIORITY, PRESETS, PRIORITY_LABELS } from "./constants.js";
import { getScoringMetrics } from "./metrics.js";
import { round1 } from "./normalize.js";

export * from "./constants.js";
export { getScoringMetrics } from "./metrics.js";

export const SCORE_DISCLAIMER =
  "The score compares plans on sample estimates and fixed rules. It is not a verified or best-possible answer.";

export const isPriority = (value) => Object.hasOwn(PRESETS, value);

function resolveWeights(request, options) {
  if (options?.weights) return options.weights;
  const priority = isPriority(request?.priority) ? request.priority : DEFAULT_PRIORITY;
  return PRESETS[priority];
}

export function scoreTrip(catalog, trip, request = {}, options = {}) {
  const weights = resolveWeights(request, options);
  const metrics = getScoringMetrics(catalog, trip);

  const components = {};
  let weighted = 0;
  let weightSum = 0;

  for (const [name, compute] of Object.entries(COMPONENTS)) {
    const result = compute(metrics);
    const weight = weights[name] ?? 0;
    components[name] = { value: result.value, weight, applies: result.applies, detail: result.detail };
    if (result.applies && weight > 0) {
      weighted += weight * result.value;
      weightSum += weight;
    }
  }

  const violations = findViolations(metrics);
  const classification = classify(violations);
  const raw = weightSum > 0 ? (100 * weighted) / weightSum : 0;

  const { total, verified } = metrics.inputs;
  const dataNotes = [];
  if (total > 0 && verified < total) {
    dataNotes.push(`${total - verified} of ${total} inputs are estimates, not verified data.`);
  }
  dataNotes.push(SCORE_DISCLAIMER);

  const explanation = Object.values(components)
    .filter((item) => item.applies && item.weight > 0)
    .map((item) => item.detail);
  for (const violation of violations) explanation.push(violation.message);

  return {
    classification,
    score: classification === "infeasible" ? 0 : round1(raw),
    components,
    violations,
    explanation,
    dataNotes,
    priority: isPriority(request?.priority) ? request.priority : DEFAULT_PRIORITY,
  };
}

export function classifyTrip(catalog, trip) {
  const violations = findViolations(getScoringMetrics(catalog, trip));
  return { classification: classify(violations), violations };
}

/** Best first: feasible, then less suitable, then infeasible; higher score first; ties keep the input order. */
export function rankTrips(catalog, trips, request = {}, options = {}) {
  return trips
    .map((trip, index) => ({ trip, index, result: scoreTrip(catalog, trip, request, options) }))
    .sort(
      (a, b) =>
        CLASSIFICATIONS.indexOf(a.result.classification) - CLASSIFICATIONS.indexOf(b.result.classification) ||
        b.result.score - a.result.score ||
        a.index - b.index
    )
    .map(({ trip, result }) => ({ trip, result }));
}

/** The short form shown beside a plan: class, score, reasons, data notes. */
export function summarizeScore(result) {
  return {
    classification: result.classification,
    score: result.score,
    priority: result.priority,
    priorityLabel: PRIORITY_LABELS[result.priority],
    explanation: result.explanation,
    violations: result.violations,
    dataNotes: result.dataNotes,
  };
}
