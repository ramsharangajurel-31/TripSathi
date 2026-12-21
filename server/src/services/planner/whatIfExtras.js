// ==========================================================================
// TripSathi planner – what-if extras (all read only, deterministic, no AI)
//
//   compareRisk        risk and feasibility of a trip before and after a scenario
//   runScenarioBoard   up to 4 scenarios side by side
//   getSensitivity     how the plan fares at other budgets
// Everything is built from simulateTrip, getFeasibility and scoreTrip.
// ==========================================================================

import { estimateEmissions } from "./environment.js";
import { getTripCosts } from "./costs.js";
import { getFeasibility } from "./feasibility.js";
import { RISK_CLASSES } from "./risk/constants.js";
import { THRESHOLDS } from "./scoring/constants.js";
import { scoreTrip, summarizeScore } from "./scoring/index.js";
import { getScenarioDefaults, scoreScenario, simulateTrip } from "./whatIf.js";

export const MAX_BOARD_SCENARIOS = 4;
export const SENSITIVITY_STEPS = Object.freeze([-30, -20, -10, 0, 10, 20, 30]); // percent of the budget

const problemKey = (item) => `${item.code}|${item.destinationId ?? ""}`;

const summarizeRisk = (report) => ({
  riskClass: report.riskClass,
  classification: report.classification,
  problems: report.items
    .filter((item) => item.hard || item.severity !== "info")
    .map((item) => ({ code: item.code, destinationId: item.destinationId ?? null, severity: item.severity, hard: Boolean(item.hard), message: item.message })),
  permits: report.permits.map((permit) => permit.name),
  betterMonths: report.betterMonths,
});

/** Risk before and after, with the problems that appeared or went away. */
export function compareRisk(catalog, trip, simulated, request = {}) {
  const before = summarizeRisk(getFeasibility(catalog, trip, request));
  const after = summarizeRisk(getFeasibility(catalog, simulated, request));

  const beforeKeys = new Set(before.problems.map(problemKey));
  const afterKeys = new Set(after.problems.map(problemKey));
  const step = RISK_CLASSES.indexOf(after.riskClass) - RISK_CLASSES.indexOf(before.riskClass);

  return {
    before,
    after,
    newProblems: after.problems.filter((item) => !beforeKeys.has(problemKey(item))),
    resolvedProblems: before.problems.filter((item) => !afterKeys.has(problemKey(item))),
    riskChange: step > 0 ? "worse" : step < 0 ? "better" : "same",
  };
}

/** Risk, emissions and the shared fit for a finished simulation. null when the scenario was invalid. */
export function describeSimulation(catalog, trip, result, request = {}) {
  if (!result.simulated) return null;
  return {
    scores: scoreScenario(catalog, trip, result, request),
    risk: compareRisk(catalog, trip, result.simulated, request),
    emissions: (() => {
      const before = estimateEmissions(catalog, trip);
      const after = estimateEmissions(catalog, result.simulated);
      return { before: before.kgCO2e, after: after.kgCO2e, change: Math.round((after.kgCO2e - before.kgCO2e) * 10) / 10, perPersonAfter: after.perPerson, note: after.note };
    })(),
  };
}

const cleanName = (name, index) => {
  const flat = String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
  return flat || `Scenario ${index + 1}`;
};

/**
 * Runs up to MAX_BOARD_SCENARIOS scenarios against one trip.
 * scenarios: [{ name?, ...fields }]; fields not given stay as the trip has them.
 * Resolves to { current, rows }. A row is { name, valid, errors? or the figures }.
 */
export function runScenarioBoard(catalog, trip, scenarios, request = {}) {
  const defaults = getScenarioDefaults(trip);

  const describe = (name, scenario) => {
    const result = simulateTrip(catalog, trip, scenario);
    if (Object.keys(result.errors).length > 0) return { name, valid: false, errors: result.errors };

    const extra = describeSimulation(catalog, trip, result, request);
    const costs = result.after;
    return {
      name,
      valid: true,
      scenario,
      changed: result.changed,
      replanned: result.replanned,
      total: costs.total,
      budget: scenario.budgetTotal,
      remaining: scenario.budgetTotal - costs.total,
      fitsBudget: costs.total <= scenario.budgetTotal,
      classification: extra.scores.after.classification,
      reasons: extra.scores.after.explanation.slice(0, 2),
      riskClass: extra.risk.after.riskClass,
      riskChange: extra.risk.riskChange,
      newProblems: extra.risk.newProblems.slice(0, 3).map((item) => item.message),
      emissionsKg: extra.emissions.after,
      warnings: result.warnings,
    };
  };

  return {
    current: describe("Current plan", defaults),
    rows: scenarios.slice(0, MAX_BOARD_SCENARIOS).map(({ name, ...fields }, index) => describe(cleanName(name, index), { ...defaults, ...fields })),
  };
}

/**
 * The plan at other budgets, from the real score. The plan itself does not change: only the
 * budget does, so the cost stays the same and only the fit moves.
 *   minimumBudget   the cheapest budget at which the plan is not over budget
 *   comfortBudget   the budget at which it is comfortably within it
 *   otherIssues     the broken rules that have nothing to do with the budget (travel time, pace,
 *                   interests, season, altitude). They are why the fit can stay "less suitable"
 *                   at every budget.
 */
export function getSensitivity(catalog, trip, request = {}) {
  const costs = getTripCosts(trip);
  const budget = Number(trip.budget?.total) || 0;

  let otherIssues = [];
  const rows = SENSITIVITY_STEPS.map((percent) => {
    const total = Math.max(1, Math.round((budget * (100 + percent)) / 100));
    const fit = summarizeScore(scoreTrip(catalog, { ...trip, budget: { ...trip.budget, total } }, request));
    if (percent === 0) otherIssues = fit.violations.filter((item) => item.code !== "OVER_BUDGET").map((item) => item.message);
    return {
      changePercent: percent,
      budget: total,
      classification: fit.classification,
      remaining: total - costs.total,
      reasons: fit.explanation.slice(0, 2),
    };
  });

  return {
    budget,
    total: costs.total,
    minimumBudget: costs.total,
    comfortBudget: Math.ceil(costs.total / THRESHOLDS.budget.comfortRatio),
    otherIssues,
    rows,
    note: "The same plan at other budgets. Other rules (travel time, pace, risk) can still make a plan less suitable. Costs are sample estimates.",
  };
}
