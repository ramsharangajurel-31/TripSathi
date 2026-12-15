// What a traveller actually spent, next to what the plan estimated.
// Pure: no database, so it is easy to test. The estimates come from the
// planner's cost model and are estimates, not prices.

import { getTripCosts } from "./planner/costs.js";

export const EXPENSE_CATEGORIES = [
  { key: "transport", label: "Transportation", estimateKey: "transport" },
  { key: "accommodation", label: "Accommodation", estimateKey: "accommodation" },
  { key: "food", label: "Food", estimateKey: "food" },
  { key: "activities", label: "Activities", estimateKey: "activities" },
  { key: "other", label: "Shopping and other", estimateKey: "misc" },
];

export const EXPENSE_KEYS = EXPENSE_CATEGORIES.map((category) => category.key);
export const MAX_EXPENSES = 300;
export const MAX_EXPENSE_AMOUNT = 10_000_000;

/**
 * trip: { days, travelers, budget }; expenses: [{ date, category, amount }]
 * Returns the totals the page shows. Unknown categories count as "other".
 */
export function summarizeExpenses(trip, expenses) {
  const costs = getTripCosts(trip);
  const budget = Number(trip?.budget?.total) || 0;

  const spentBy = Object.fromEntries(EXPENSE_KEYS.map((key) => [key, 0]));
  const byDate = new Map();
  let spent = 0;

  for (const entry of expenses ?? []) {
    const amount = Number(entry.amount) || 0;
    const key = EXPENSE_KEYS.includes(entry.category) ? entry.category : "other";
    spentBy[key] += amount;
    spent += amount;
    byDate.set(entry.date, (byDate.get(entry.date) ?? 0) + amount);
  }

  return {
    spent,
    budget,
    estimate: costs.total,
    remaining: budget - spent,
    overBy: Math.max(0, spent - budget),
    isOverBudget: spent > budget,
    // Compared with the plan's own estimate (a rough guide, not a limit).
    differenceFromEstimate: spent - costs.total,
    perPerson: costs.headcount > 0 ? Math.round(spent / costs.headcount) : 0,
    categories: EXPENSE_CATEGORIES.map(({ key, label, estimateKey }) => ({
      key,
      label,
      spent: spentBy[key],
      estimate: costs[estimateKey],
    })),
    days: [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, total]) => ({ date, spent: total })),
  };
}
