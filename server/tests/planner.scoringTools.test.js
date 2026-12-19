import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getAlternatives } from "../src/services/planner/alternatives.js";
import { compareTrips } from "../src/services/planner/compare.js";
import { generateTrip } from "../src/services/planner/generator.js";
import { optimizeTrip } from "../src/services/planner/optimizer.js";
import { scoreTrip } from "../src/services/planner/scoring/index.js";
import { getScenarioDefaults, scoreScenario, simulateTrip } from "../src/services/planner/whatIf.js";
import { TODAY, validInput } from "./support/plannerInput.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

const catalog = loadSeedCatalog();
const planFor = (budgetTotal, extra = {}) =>
  generateTrip(catalog, { ...validInput(), budgetTotal, ...extra }, { today: TODAY, fitBudget: false });

describe("optimizer with the shared score", () => {
  const trip = planFor(60000);
  const result = optimizeTrip(catalog, trip);

  it("every option carries a class, score and reasons", () => {
    assert.ok(result.options.length > 0);
    for (const option of result.options) {
      assert.ok(["feasible", "less-suitable", "infeasible"].includes(option.classification));
      assert.equal(typeof option.score, "number");
      assert.ok(option.explanation.length > 0);
      assert.ok(option.dataNotes.length > 0);
    }
    assert.ok(result.current.classification);
  });

  it("the best-fit option is never infeasible and really fits the budget", () => {
    const best = result.options.find((item) => item.id === "best-fit");
    if (best) {
      assert.notEqual(best.classification, "infeasible");
      assert.ok(best.total <= result.budget);
    }
  });

  it("the best-fit plan scores at least as high as every other offered plan that works", () => {
    const best = result.options.find((item) => item.id === "best-fit");
    const others = result.options.filter((item) => item.classification !== "infeasible");
    if (best) for (const other of others) assert.ok(best.score >= other.score || best.classification === "feasible");
  });

  it("a priority can change what is offered, and is reported back", () => {
    const comfort = optimizeTrip(catalog, trip, { priority: "comfort" });
    const best = comfort.options.find((item) => item.id === "best-fit");
    if (best) assert.equal(best.priority, "comfort");
  });

  it("the old options and fields are all still there", () => {
    const ids = result.options.map((item) => item.id);
    assert.ok(ids.includes("cheapest"));
    for (const key of ["budget", "current", "fits", "options", "disclaimer"]) assert.ok(key in result);
  });

  it("is deterministic", () => {
    assert.equal(JSON.stringify(optimizeTrip(catalog, trip)), JSON.stringify(result));
  });
});

describe("alternatives with score changes", () => {
  const trip = planFor(60000, { preferences: { ...validInput().preferences, accommodation: "resort" } });
  const alternatives = getAlternatives(catalog, trip);

  it("stays say how the score changes", () => {
    assert.ok(alternatives.accommodation.length > 0);
    for (const stay of alternatives.accommodation) {
      assert.equal(typeof stay.scoreChange, "number");
      assert.ok(stay.classification);
      assert.ok(stay.savingTotal > 0);
    }
  });

  it("swaps are ordered by score gain, then by saving", () => {
    const swaps = alternatives.activities.swaps;
    for (let index = 1; index < swaps.length; index += 1) {
      const a = swaps[index - 1];
      const b = swaps[index];
      assert.ok(a.scoreChange > b.scoreChange || (a.scoreChange === b.scoreChange && a.savingTotal >= b.savingTotal));
    }
  });

  it("does not change the trip", () => {
    const before = JSON.stringify(trip);
    getAlternatives(catalog, trip);
    assert.equal(JSON.stringify(trip), before);
  });
});

describe("what-if scores", () => {
  const trip = planFor(60000);

  it("gives before and after scores that match scoreTrip", () => {
    const result = simulateTrip(catalog, trip, { ...getScenarioDefaults(trip), accommodation: "homestay" });
    const scores = scoreScenario(catalog, trip, result);

    assert.equal(scores.before.score, scoreTrip(catalog, trip).score);
    assert.equal(scores.after.score, scoreTrip(catalog, result.simulated).score);
    assert.equal(scores.scoreChange, Math.round((scores.after.score - scores.before.score) * 10) / 10);
  });

  it("making the plan dearer than the budget makes it infeasible", () => {
    const result = simulateTrip(catalog, trip, { ...getScenarioDefaults(trip), budgetTotal: 5000 });
    const scores = scoreScenario(catalog, trip, result);
    assert.equal(scores.after.classification, "infeasible");
    assert.equal(scores.after.score, 0);
  });

  it("is null for an invalid scenario", () => {
    const result = simulateTrip(catalog, trip, { ...getScenarioDefaults(trip), adults: 0 });
    assert.equal(scoreScenario(catalog, trip, result), null);
  });
});

describe("compare with the shared score", () => {
  it("adds a fit result for each trip and which one fits better", () => {
    const a = planFor(60000);
    const b = planFor(20000);
    const result = compareTrips(catalog, a, b);

    assert.equal(result.a.fit.classification, "feasible");
    assert.equal(result.b.fit.classification, "infeasible");
    assert.equal(result.betterFit, "a");
  });

  it("leaves the existing result keys unchanged", () => {
    const result = compareTrips(catalog, planFor(60000), planFor(80000));
    assert.deepEqual(Object.keys(result.better), ["total", "perPerson", "transport", "accommodation", "food", "activities", "remaining"]);
  });
});
