// Plain-language names for the planner's fit classes (see the server's scoring
// module). Travellers see the class and the reasons, not the 0 to 100 number.

export const FIT_LABELS = {
  feasible: { text: "Works well", variant: "success" },
  "less-suitable": { text: "Less suitable", variant: "warning" },
  infeasible: { text: "Cannot work as planned", variant: "danger" },
};

export const fitLabel = (classification) => FIT_LABELS[classification] ?? { text: "Not rated", variant: "neutral" };

export const PRIORITY_OPTIONS = [
  { value: "balanced", label: "Balanced" },
  { value: "budget", label: "Lowest cost" },
  { value: "comfort", label: "Comfort" },
  { value: "interests", label: "My interests" },
];

/** "Works well" -> "Less suitable": what a change does to the plan's fit. */
export function describeFitChange(before, after) {
  if (!before || !after) return "";
  if (before.classification !== after.classification) {
    return `${fitLabel(before.classification).text} to ${fitLabel(after.classification).text}`;
  }
  const change = after.score - before.score;
  if (change > 0.5) return `${fitLabel(after.classification).text}, a better match for you`;
  if (change < -0.5) return `${fitLabel(after.classification).text}, a weaker match for you`;
  return `${fitLabel(after.classification).text}, about the same`;
}

export const RISK_LABELS = {
  low: { text: "Low risk", variant: "success" },
  moderate: { text: "Moderate risk", variant: "info" },
  high: { text: "High risk", variant: "warning" },
  severe: { text: "Severe risk", variant: "danger" },
};

export const riskLabel = (riskClass) => RISK_LABELS[riskClass] ?? { text: "Not rated", variant: "neutral" };
