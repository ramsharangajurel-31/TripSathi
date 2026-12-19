import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { generateTrip } from "../src/services/planner/generator.js";
import { optimizeTrip } from "../src/services/planner/optimizer.js";
import { getScenarioDefaults, simulateTrip } from "../src/services/planner/whatIf.js";
import { TODAY, validInput } from "./support/plannerInput.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

const catalog = loadSeedCatalog();
const planFor = (budgetTotal, preferences = {}) =>
  generateTrip(catalog, { ...validInput(), budgetTotal, preferences: { ...validInput().preferences, ...preferences } }, { today: TODAY, fitBudget: false });

describe("the budget optimizer", () => {
  it("offers a plan that really fits, and its totals match the simulator", () => {
    const trip = planFor(60000);
    const result = optimizeTrip(catalog, trip);

    assert.ok(result.options.length > 0);
    for (const option of result.options.filter((item) => item.overBy === 0)) {
      const check = simulateTrip(catalog, trip, { ...getScenarioDefaults(trip), ...option.scenario });
      assert.equal(check.after.total, option.total, "same cost model as the what-if simulator");
      assert.ok(option.total <= result.budget);
      assert.equal(option.remaining, result.budget - option.total);
    }
  });

  it("the cheapest option is never dearer than any other option", () => {
    const result = optimizeTrip(catalog, planFor(60000));
    const cheapest = result.options.find((item) => item.id === "cheapest");
    for (const option of result.options) assert.ok(cheapest.total <= option.total);
  });

  it("with a tight budget, suggests changes that bring the plan under it", () => {
    const trip = planFor(40000, { accommodation: "resort", transport: "private-car", pace: "packed" });
    const result = optimizeTrip(catalog, trip);

    assert.equal(result.fits, false, "the starting plan is over budget");
    const fitting = result.options.filter((item) => item.overBy === 0);
    assert.ok(fitting.length > 0, "something fits");
    assert.ok(fitting.every((item) => item.changes.length > 0));
    assert.ok(fitting.every((item) => item.savesVsCurrent > 0));
  });

  it("says plainly when nothing can fit", () => {
    const result = optimizeTrip(catalog, planFor(5000));
    const cheapest = result.options.find((item) => item.id === "cheapest");
    assert.ok(cheapest);
    assert.ok(cheapest.overBy > 0 || result.fits);
    if (cheapest.overBy > 0) assert.match(cheapest.reason, /over your budget/);
  });

  it("does not change the trip it is given", () => {
    const trip = planFor(60000);
    const before = JSON.stringify(trip);
    optimizeTrip(catalog, trip);
    assert.equal(JSON.stringify(trip), before);
  });
});
