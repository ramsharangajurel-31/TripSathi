import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getTripCosts } from "../src/services/planner/costs.js";
import { EMISSION_FACTORS, estimateEmissions, segmentKg } from "../src/services/planner/environment.js";
import { generateTrip } from "../src/services/planner/generator.js";
import { getRouteLeg } from "../src/services/planner/route.js";
import { parseSeasonMonths } from "../src/services/planner/risk/seasons.js";
import { scoreTrip } from "../src/services/planner/scoring/index.js";
import { getScenarioDefaults, simulateTrip } from "../src/services/planner/whatIf.js";
import { MAX_BOARD_SCENARIOS, SENSITIVITY_STEPS, compareRisk, describeSimulation, getSensitivity, runScenarioBoard } from "../src/services/planner/whatIfExtras.js";
import { TODAY, validInput } from "./support/plannerInput.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

const catalog = loadSeedCatalog();
const trip = generateTrip(catalog, validInput(), { today: TODAY }); // 4 days in Pokhara, NPR 36,225, budget 45,000
const base = getScenarioDefaults(trip);
const run = (changes, subject = trip) => simulateTrip(catalog, subject, { ...getScenarioDefaults(subject), ...changes });

// A month in which Pokhara is NOT in season, found from the catalog's own text.
const season = parseSeasonMonths(catalog.getDestination("pokhara").bestSeason);
const offMonth = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find((month) => season && !season.has(month));

describe("what-if: a new departure date", () => {
  it("moves the dates but changes no cost and does not re-plan", () => {
    const result = run({ departureDate: "2027-07-10" });
    assert.deepEqual(result.errors, {});
    assert.equal(result.changed, true);
    assert.equal(result.replanned, false);
    assert.equal(result.simulated.departureDate, "2027-07-10");
    assert.equal(result.simulated.returnDate, "2027-07-13"); // 4 days: 10, 11, 12, 13 July
    assert.equal(result.after.total, 36225);
    assert.deepEqual(Object.values(result.deltas).filter((value) => value !== 0), []);
    assert.deepEqual(result.simulated.days, trip.days, "the plan itself is unchanged");
  });

  it("rejects an impossible or malformed date and keeps the old one when none is given", () => {
    assert.ok(run({ departureDate: "2027-02-31" }).errors.departureDate);
    assert.ok(run({ departureDate: "next week" }).errors.departureDate);
    assert.ok(run({ departureDate: 20270310 }).errors.departureDate);
    assert.equal(simulateTrip(catalog, trip, { ...base, departureDate: undefined }).changed, false);
  });

  it("the season check sees the new date: leaving in an off-season month adds a problem", () => {
    if (!offMonth) return; // Pokhara is in season all year: nothing to test
    const month = String(offMonth).padStart(2, "0");
    const result = run({ departureDate: `2027-${month}-05` });
    const risk = compareRisk(catalog, trip, result.simulated);
    assert.ok(risk.newProblems.some((item) => /OUT_OF_SEASON/.test(item.code)), JSON.stringify(risk.newProblems));
    assert.equal(risk.before.problems.some((item) => /OUT_OF_SEASON/.test(item.code)), false);
  });
});

describe("what-if: changing places", () => {
  it("adding a place re-plans and keeps both places", () => {
    const result = run({ destinationIds: ["pokhara", "chitwan"], days: 6 });
    assert.deepEqual(result.errors, {});
    assert.equal(result.replanned, true);
    assert.deepEqual([...result.simulated.destinationIds].sort(), ["chitwan", "pokhara"]);
    assert.equal(result.simulated.days.length, 6);
    assert.ok(result.warnings.some((text) => /places/.test(text)));
  });

  it("the same places in another order are not a change", () => {
    const two = generateTrip(catalog, validInput({ destinationIds: ["pokhara", "chitwan"], returnDate: "2027-03-15" }), { today: TODAY });
    const result = run({ destinationIds: [...two.destinationIds].reverse() }, two);
    assert.equal(result.changed, false);
    assert.equal(result.replanned, false);
  });

  it("rejects no places, too many, duplicates, unknown places and the wrong type", () => {
    assert.ok(run({ destinationIds: [] }).errors.destinationIds);
    assert.ok(run({ destinationIds: ["pokhara", "chitwan", "lumbini", "bandipur", "nagarkot"] }).errors.destinationIds);
    assert.ok(run({ destinationIds: ["pokhara", "pokhara"] }).errors.destinationIds);
    assert.ok(run({ destinationIds: ["atlantis"] }).errors.destinationIds);
    assert.ok(run({ destinationIds: "pokhara" }).errors.destinationIds);
    assert.ok(run({ destinationIds: [42] }).errors.destinationIds);
  });

  it("two places need at least two days", () => {
    assert.ok(run({ destinationIds: ["pokhara", "chitwan"], days: 1 }).errors.days);
  });
});

describe("what-if: the saved trip is never changed", () => {
  it("date, place and board runs leave the original untouched", () => {
    const copy = JSON.parse(JSON.stringify(trip));
    run({ departureDate: "2027-07-10" });
    run({ destinationIds: ["pokhara", "chitwan"], days: 6 });
    runScenarioBoard(catalog, trip, [{ transport: "flight" }, { budgetTotal: 20000 }]);
    getSensitivity(catalog, trip);
    assert.deepEqual(trip, copy);
  });
});

describe("risk, fit and emissions of a simulation", () => {
  it("returns scores, risk and emissions, and null for an invalid scenario", () => {
    const result = run({ accommodation: "homestay" });
    const extra = describeSimulation(catalog, trip, result);
    assert.ok(extra.scores.before.classification && extra.scores.after.classification);
    assert.ok(["low", "moderate", "high", "severe"].includes(extra.risk.after.riskClass));
    assert.ok(["better", "worse", "same"].includes(extra.risk.riskChange));
    assert.equal(typeof extra.emissions.after, "number");

    assert.equal(describeSimulation(catalog, trip, run({ budgetTotal: 5 })), null);
  });

  it("a change that touches neither the place nor the date leaves the risk unchanged", () => {
    const risk = compareRisk(catalog, trip, run({ budgetTotal: 60000 }).simulated);
    assert.equal(risk.riskChange, "same");
    assert.deepEqual(risk.newProblems, []);
    assert.deepEqual(risk.resolvedProblems, []);
  });
});

describe("indicative emissions", () => {
  it("per-segment arithmetic, by hand", () => {
    assert.equal(EMISSION_FACTORS.coachPerPassengerKm, 0.02717);
    assert.ok(Math.abs(segmentKg({ mode: "tourist-bus", distanceKm: 100 }, 3) - 100 * 3 * 0.02717) < 1e-9); // 8.151
    assert.ok(Math.abs(segmentKg({ mode: "private-car", distanceKm: 100 }, 5) - 100 * 2 * 0.17) < 1e-9); // 2 cars: 34
    assert.ok(Math.abs(segmentKg({ mode: "private-car", distanceKm: 100 }, 4) - 100 * 1 * 0.17) < 1e-9); // 1 car: 17
    assert.ok(Math.abs(segmentKg({ mode: "flight", distanceKm: 140 }, 2) - (140 / 1.4) * 2 * 0.27257) < 1e-9); // 54.514
    assert.equal(segmentKg({ mode: "tourist-bus", distanceKm: 0 }, 3), 0);
    assert.equal(segmentKg({ mode: "tourist-bus", distanceKm: 100 }, 0), 0);
  });

  it("a Kathmandu-Pokhara-Kathmandu bus trip for 3 equals the leg distances times the factor", () => {
    const out = getRouteLeg(catalog, "kathmandu", "pokhara", "tourist-bus").distanceKm;
    const back = getRouteLeg(catalog, "pokhara", "kathmandu", "tourist-bus").distanceKm;
    const result = estimateEmissions(catalog, trip);
    assert.ok(out > 0 && back > 0);
    assert.ok(Math.abs(result.kgCO2e - Math.round((out + back) * 3 * 0.02717 * 10) / 10) <= 0.2, `${result.kgCO2e}`);
    assert.match(result.note, /Indicative/);
  });

  it("flying emits more than the bus on the same trip, and the what-if shows it", () => {
    const result = run({ transport: "flight" });
    const extra = describeSimulation(catalog, trip, result);
    assert.ok(extra.emissions.change > 0, JSON.stringify(extra.emissions));
  });
});

describe("the scenario board", () => {
  it("runs up to 4 scenarios, names them, and marks an invalid one", () => {
    const board = runScenarioBoard(catalog, trip, [{ name: "  Cheaper   stay ", accommodation: "homestay" }, { budgetTotal: 20000 }, { days: 0 }, { pace: "relaxed" }, { pace: "packed" }]);
    assert.equal(MAX_BOARD_SCENARIOS, 4);
    assert.equal(board.rows.length, 4);
    assert.equal(board.rows[0].name, "Cheaper stay");
    assert.equal(board.rows[1].name, "Scenario 2");
    assert.equal(board.rows[2].valid, false);
    assert.ok(board.rows[2].errors.days);
    assert.equal(board.current.name, "Current plan");
    assert.equal(board.current.total, 36225);
  });

  it("a budget below the cost is over budget and infeasible; the figures are by hand", () => {
    const row = runScenarioBoard(catalog, trip, [{ budgetTotal: 20000 }]).rows[0];
    assert.equal(row.total, 36225);
    assert.equal(row.remaining, 20000 - 36225);
    assert.equal(row.fitsBudget, false);
    assert.equal(row.classification, "infeasible");
  });

  it("the cheaper stay costs less than the current plan", () => {
    const board = runScenarioBoard(catalog, trip, [{ accommodation: "homestay" }]);
    assert.ok(board.rows[0].total < board.current.total);
    assert.equal(board.rows[0].changed, true);
  });

  it("every row can be saved: it carries its full scenario", () => {
    const row = runScenarioBoard(catalog, trip, [{ pace: "relaxed" }]).rows[0];
    assert.equal(row.scenario.pace, "relaxed");
    assert.equal(row.scenario.budgetTotal, 45000);
  });
});

describe("budget sensitivity", () => {
  const result = getSensitivity(catalog, trip);

  it("lists the broken rules that are not about the budget", () => {
    assert.ok(Array.isArray(result.otherIssues));
    for (const message of result.otherIssues) assert.equal(typeof message, "string");
    assert.ok(!result.otherIssues.some((message) => /more than the budget/.test(message)));
  });

  it("has one row per step, with the budget moved by that percent", () => {
    assert.deepEqual(result.rows.map((row) => row.changePercent), [...SENSITIVITY_STEPS]);
    assert.deepEqual(result.rows.map((row) => row.budget), [31500, 36000, 40500, 45000, 49500, 54000, 58500]);
  });

  it("the plan is infeasible below its cost and not above it (36,225)", () => {
    assert.equal(result.total, 36225);
    assert.equal(result.rows[0].classification, "infeasible"); // 31,500
    assert.equal(result.rows[1].classification, "infeasible"); // 36,000
    assert.notEqual(result.rows[2].classification, "infeasible"); // 40,500
    assert.equal(result.rows[1].remaining, 36000 - 36225);
  });

  it("the minimum budget is exactly the cost: one rupee less is over budget, the cost itself is not", () => {
    assert.equal(result.minimumBudget, 36225);
    const at = (total) => scoreTrip(catalog, { ...trip, budget: { ...trip.budget, total } });
    assert.ok(at(36224).violations.some((item) => item.code === "OVER_BUDGET"));
    assert.ok(!at(36225).violations.some((item) => item.code === "OVER_BUDGET"));
  });

  it("the comfort budget is the cost divided by 0.9, rounded up (40,250)", () => {
    assert.equal(result.comfortBudget, 40250);
  });

  it("does not change with the trip's own budget except through the rows", () => {
    assert.equal(getTripCosts(trip).total, 36225);
    assert.equal(result.budget, 45000);
  });
});
