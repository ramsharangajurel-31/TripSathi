// ==========================================================================
// One small function per score component. Each returns
//   { value: 0..1 | null, applies, detail }
// `value: null` (applies: false) means "not enough data": the component is
// left out of the score and is never counted as good.
// ==========================================================================

import { formatCurrency } from "../format.js";
import { RISK_CLASS_VALUE } from "../risk/constants.js";
import { THRESHOLDS } from "./constants.js";
import { clamp01, fallingScore, round3 } from "./normalize.js";

const notApplicable = (detail) => ({ value: null, applies: false, detail });
const applies = (value, detail) => ({ value: round3(clamp01(value)), applies: true, detail });

export function budgetFit(metrics) {
  if (metrics.budget <= 0) return notApplicable("No budget was set.");

  const total = metrics.costs.total;
  const ratio = total / metrics.budget;
  const value = ratio > 1 ? 0 : fallingScore(ratio, THRESHOLDS.budget.comfortRatio, 1);

  return applies(
    value,
    ratio > 1
      ? `Over the budget by ${formatCurrency(total - metrics.budget)}.`
      : `Fits the budget with ${formatCurrency(metrics.budget - total)} to spare.`
  );
}

export function travelShare(metrics) {
  const usable = metrics.days * THRESHOLDS.travel.usableHoursPerDay;
  // Rounded so a share exactly on a threshold (9.6 / 12 = 0.8) is not lost to floating-point error.
  return usable > 0 ? Math.round((metrics.travelHours / usable) * 10_000) / 10_000 : 0;
}

export function timeEfficiency(metrics) {
  if (metrics.days <= 0) return notApplicable("The trip has no days.");

  const share = travelShare(metrics);
  // 1 with no travel, falling to 0 at zeroAt.
  const value = 1 - clamp01(share / THRESHOLDS.travel.zeroAt);

  return applies(
    value,
    `${metrics.travelHours} hours of travel in ${metrics.days} ${metrics.days === 1 ? "day" : "days"} (${Math.round(share * 100)}% of usable time).`
  );
}

export function interestMatch(metrics) {
  const wanted = metrics.wantedInterests.length;
  if (wanted === 0) return notApplicable("No interests were chosen.");

  const matched = metrics.matchedInterests.length;
  return applies(matched / wanted, `${matched} of ${wanted} chosen interests have an activity in the plan.`);
}

export function comfortFit(metrics) {
  const parts = [];

  const difference = Math.abs(metrics.activitiesPerDay - metrics.targetPerDay);
  parts.push(1 - clamp01(difference / THRESHOLDS.pace.zeroAtDifference));

  parts.push(metrics.hardestRank <= metrics.allowedRank ? 1 : 0);

  parts.push(fallingScore(metrics.longestLegHours, THRESHOLDS.longLegHours, THRESHOLDS.longLegHours * 2));

  const value = parts.reduce((sum, part) => sum + part, 0) / parts.length;
  return applies(
    value,
    `${Math.round(metrics.activitiesPerDay * 10) / 10} activities per day (your pace asks for ${metrics.targetPerDay}); longest single leg ${metrics.longestLegHours} hours.`
  );
}

export function dataQuality(metrics) {
  const { total, verified } = metrics.inputs;
  if (total === 0) return notApplicable("No priced inputs.");

  return applies(verified / total, `${verified} of ${total} inputs are verified; the rest are estimates.`);
}

// Season: the share of the trip's days that fall in each destination's usual best
// season. It is a calendar rule, not a weather forecast (live weather is Phase 6).
export function seasonFit(metrics) {
  const { judgedDays, inSeasonDays } = metrics.season ?? {};
  if (!judgedDays) return notApplicable("No readable best-season data for these destinations.");
  return applies(inSeasonDays / judgedDays, `${inSeasonDays} of ${judgedDays} days fall in the usual best season.`);
}

// Risk: the trip's worst risk class (low 1, moderate 0.75, high 0.4, severe 0).
export function riskPenalty(metrics) {
  if (!metrics.risk) return notApplicable("Risk was not assessed.");
  const { riskClass } = metrics.risk;
  return applies(RISK_CLASS_VALUE[riskClass] ?? 1, `Risk class: ${riskClass}.`);
}

export const COMPONENTS = Object.freeze({
  budgetFit,
  timeEfficiency,
  interestMatch,
  comfortFit,
  seasonFit,
  riskPenalty,
  dataQuality,
});
