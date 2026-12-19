// ==========================================================================
// TripSathi planner – feasibility and risk report for one trip
//
// Combines the risk checks (season, altitude, closures, hazards, permits) with
// the shared score's class. Read only: nothing is saved and it never blocks
// saving; the traveller decides. Costs of permits are NOT included anywhere.
// ==========================================================================

import { assessTrip } from "./risk/assess.js";
import { RISK_DISCLAIMER } from "./risk/constants.js";
import { scoreTrip, summarizeScore } from "./scoring/index.js";

export function getFeasibility(catalog, trip, request = {}) {
  const risk = assessTrip(catalog, trip);
  const fit = summarizeScore(scoreTrip(catalog, trip, request));

  return {
    classification: fit.classification,
    riskClass: risk.riskClass,
    // Worst first, so the screen can show the most important problem on top.
    items: [...risk.items].sort(
      (a, b) => Number(b.hard) - Number(a.hard) || ["info", "moderate", "high", "severe"].indexOf(b.severity) - ["info", "moderate", "high", "severe"].indexOf(a.severity)
    ),
    permits: risk.permits,
    betterMonths: risk.betterMonths,
    explanation: fit.explanation,
    violations: fit.violations,
    dataNotes: [...risk.dataNotes.filter((note) => note !== RISK_DISCLAIMER), ...fit.dataNotes],
    disclaimer: RISK_DISCLAIMER,
    priority: fit.priority,
  };
}
