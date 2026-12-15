// Quick planner: which destinations fit a budget?
//
// A destination's `costPerDay` is an ESTIMATE of one traveller's stay, food and
// local transport for one day, at each budget level. This multiplies it by the
// days and travellers and compares it with the budget. It is a first filter,
// not a quote: getting to the destination and paid activities are extra, and
// the full planner (which costs those too) stays the source of the real figure.

export const BUDGET_LEVELS = [
  { value: "budget", label: "Budget" },
  { value: "standard", label: "Standard" },
  { value: "premium", label: "Premium" },
];

export const LIMITS = {
  days: { min: 1, max: 30 },
  travelers: { min: 1, max: 20 },
  budget: { min: 1000, max: 10_000_000 },
};

/** Estimated cost per traveller per day at a level, or null when the destination has none. */
export function dailyEstimate(destination, level) {
  const costs = destination?.costPerDay?.[level];
  if (!costs) return null;
  const total = Number(costs.stay) + Number(costs.food) + Number(costs.localTransport);
  return Number.isFinite(total) ? total : null;
}

/**
 * Checks the form values. Returns { values, errors }: `values` are whole numbers
 * (or null where invalid), `errors` has a message per invalid field.
 */
export function readPlannerForm(raw) {
  const errors = {};
  const whole = (value, key, label) => {
    const text = String(value ?? "").trim();
    const number = Number(text);
    const { min, max } = LIMITS[key];
    if (text === "" || !Number.isInteger(number) || number < min || number > max) {
      errors[key] = `${label} must be a whole number from ${min.toLocaleString("en")} to ${max.toLocaleString("en")}.`;
      return null;
    }
    return number;
  };

  const values = {
    days: whole(raw.days, "days", "Days"),
    travelers: whole(raw.travelers, "travelers", "Travellers"),
    budget: whole(raw.budget, "budget", "Budget"),
    level: BUDGET_LEVELS.some((item) => item.value === raw.level) ? raw.level : "standard",
    interest: raw.interest || "",
  };

  return { values, errors };
}

/**
 * Destinations that fit the budget, best first.
 *
 * Returns { matches, cheapest, total }:
 *   matches  up to `limit` of { destination, cost, headroom, tight, interestMatch }
 *            where `cost` is the estimate for the whole group and `headroom` what is left
 *   cheapest the lowest-cost destination when nothing fits (to say what would)
 *   total    how many destinations fit
 */
export function matchDestinations(destinations, { days, travelers, budget, level, interest }, limit = 6) {
  const priced = destinations
    .map((destination) => {
      const daily = dailyEstimate(destination, level);
      if (daily === null) return null;
      const cost = daily * days * travelers;
      return {
        destination,
        cost,
        headroom: budget - cost,
        tight: cost > budget * 0.8,
        interestMatch: Boolean(interest) && destination.interests?.includes(interest),
      };
    })
    .filter(Boolean);

  const fitting = priced
    .filter((item) => item.cost <= budget)
    .sort(
      (a, b) =>
        Number(b.interestMatch) - Number(a.interestMatch) ||
        Number(b.destination.popular) - Number(a.destination.popular) ||
        (b.destination.rating ?? 0) - (a.destination.rating ?? 0) ||
        a.cost - b.cost ||
        a.destination.name.localeCompare(b.destination.name)
    );

  const cheapest = fitting.length === 0 ? [...priced].sort((a, b) => a.cost - b.cost)[0] ?? null : null;

  return { matches: fitting.slice(0, limit), cheapest, total: fitting.length };
}
