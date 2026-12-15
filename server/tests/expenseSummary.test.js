import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { EXPENSE_KEYS, summarizeExpenses } from "../src/services/expenseSummary.js";
import { getTripCosts } from "../src/services/planner/costs.js";
import { generateTrip } from "../src/services/planner/generator.js";
import { TODAY, validInput } from "./support/plannerInput.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

const trip = generateTrip(loadSeedCatalog(), validInput(), { today: TODAY });

describe("the spending summary", () => {
  it("is all zero with no expenses, and still shows the estimates", () => {
    const summary = summarizeExpenses(trip, []);
    assert.equal(summary.spent, 0);
    assert.equal(summary.remaining, trip.budget.total);
    assert.equal(summary.isOverBudget, false);
    assert.equal(summary.estimate, getTripCosts(trip).total);
    assert.deepEqual(summary.categories.map((category) => category.key), EXPENSE_KEYS);
    assert.deepEqual(summary.days, []);
  });

  it("adds up by category and by day", () => {
    const summary = summarizeExpenses(trip, [
      { date: "2027-03-11", category: "food", amount: 500 },
      { date: "2027-03-10", category: "food", amount: 300 },
      { date: "2027-03-10", category: "transport", amount: 1200 },
      { date: "2027-03-12", category: "other", amount: 250 },
    ]);

    assert.equal(summary.spent, 2250);
    const by = Object.fromEntries(summary.categories.map((category) => [category.key, category.spent]));
    assert.deepEqual(by, { transport: 1200, accommodation: 0, food: 800, activities: 0, other: 250 });
    assert.deepEqual(summary.days, [
      { date: "2027-03-10", spent: 1500 },
      { date: "2027-03-11", spent: 500 },
      { date: "2027-03-12", spent: 250 },
    ]);
    assert.equal(summary.remaining, trip.budget.total - 2250);
    assert.equal(summary.differenceFromEstimate, 2250 - summary.estimate);
  });

  it("compares 'other' with the plan's miscellaneous estimate", () => {
    const other = summarizeExpenses(trip, []).categories.find((category) => category.key === "other");
    assert.equal(other.estimate, getTripCosts(trip).misc);
  });

  it("says when the budget is passed", () => {
    const summary = summarizeExpenses(trip, [{ date: "2027-03-10", category: "food", amount: trip.budget.total + 1 }]);
    assert.equal(summary.isOverBudget, true);
    assert.equal(summary.overBy, 1);
    assert.ok(summary.remaining < 0);
  });

  it("counts an unknown category as other", () => {
    const summary = summarizeExpenses(trip, [{ date: "2027-03-10", category: "mystery", amount: 100 }]);
    assert.equal(summary.categories.find((category) => category.key === "other").spent, 100);
  });
});
