// ==========================================================================
// The rules that decide a plan's class. Each rule has a stable `code` so
// tests and screens can refer to it. `hard` rules make a plan infeasible;
// soft rules make it less suitable.
// ==========================================================================

import { formatCurrency } from "../format.js";
import { THRESHOLDS } from "./constants.js";
import { travelShare } from "./components.js";

export const RULES = Object.freeze([
  {
    code: "OVER_BUDGET",
    hard: true,
    check: (m) =>
      m.budget > 0 && m.costs.total > m.budget
        ? `The plan costs ${formatCurrency(m.costs.total - m.budget)} more than the budget.`
        : null,
  },
  {
    code: "NO_TIME_FOR_ACTIVITIES",
    hard: true,
    check: (m) =>
      m.days > 0 && travelShare(m) >= THRESHOLDS.travel.hardAt
        ? `Travel takes ${Math.round(travelShare(m) * 100)}% of the usable time, which leaves no time for activities.`
        : null,
  },
  {
    code: "TOO_MUCH_TRAVEL",
    hard: false,
    check: (m) => {
      const share = travelShare(m);
      return share > THRESHOLDS.travel.softAt && share < THRESHOLDS.travel.hardAt
        ? `Travel takes ${Math.round(share * 100)}% of the usable time.`
        : null;
    },
  },
  {
    code: "INTENSITY_ABOVE_SETTING",
    hard: false,
    check: (m) => (m.hardestRank > m.allowedRank ? "An activity is harder than the intensity you chose." : null),
  },
  {
    code: "LOW_INTEREST_MATCH",
    hard: false,
    check: (m) => {
      const wanted = m.wantedInterests.length;
      return wanted > 0 && m.matchedInterests.length / wanted < THRESHOLDS.interest.softBelow
        ? `Only ${m.matchedInterests.length} of ${wanted} chosen interests have an activity.`
        : null;
    },
  },
  {
    code: "LONG_LEG_FOR_RELAXED_PACE",
    hard: false,
    check: (m) =>
      m.paceId === "relaxed" && m.longestLegHours > THRESHOLDS.longLegHours
        ? `One leg takes ${m.longestLegHours} hours, which is long for a relaxed pace.`
        : null,
  },
]);

export function findViolations(metrics) {
  const violations = [];
  for (const rule of RULES) {
    const message = rule.check(metrics);
    if (message) violations.push({ code: rule.code, message, hard: rule.hard });
  }
  // Season, altitude, closures and hazards (see ../risk/assess.js).
  if (metrics.risk) violations.push(...metrics.risk.violations);
  return violations;
}

export function classify(violations) {
  if (violations.some((item) => item.hard)) return "infeasible";
  return violations.length > 0 ? "less-suitable" : "feasible";
}
