import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { generateTrip } from "../src/services/planner/generator.js";
import { budgetFit, comfortFit, dataQuality, interestMatch, riskPenalty, seasonFit, timeEfficiency } from "../src/services/planner/scoring/components.js";
import { classify, findViolations } from "../src/services/planner/scoring/constraints.js";
import { PRESETS, THRESHOLDS, TRAVELLER_PRIORITIES } from "../src/services/planner/scoring/constants.js";
import { classifyTrip, rankTrips, scoreTrip, summarizeScore } from "../src/services/planner/scoring/index.js";
import { TODAY, validInput } from "./support/plannerInput.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

const catalog = loadSeedCatalog();

// A neutral set of metrics that breaks no rule. Tests change one thing at a time.
const metrics = (overrides = {}) => ({
  costs: { total: 50000 },
  budget: 100000,
  days: 4,
  activityCount: 8,
  activitiesPerDay: 2,
  targetPerDay: 2,
  paceId: "balanced",
  travelHours: 6,
  longestLegHours: 4,
  wantedInterests: ["nature", "culture"],
  matchedInterests: ["nature", "culture"],
  allowedRank: 1,
  hardestRank: 1,
  inputs: { total: 4, verified: 2 },
  ...overrides,
});

const codes = (m) => findViolations(m).map((item) => item.code);

describe("score components (hand-calculated)", () => {
  it("budgetFit: 1 up to 90 %, falling in a line to 0 at 100 %", () => {
    assert.equal(budgetFit(metrics({ costs: { total: 90000 } })).value, 1);
    assert.equal(budgetFit(metrics({ costs: { total: 95000 } })).value, 0.5);
    assert.equal(budgetFit(metrics({ costs: { total: 100000 } })).value, 0);
    assert.equal(budgetFit(metrics({ costs: { total: 120000 } })).value, 0);
  });

  it("budgetFit is not applicable without a budget", () => {
    const result = budgetFit(metrics({ budget: 0 }));
    assert.equal(result.applies, false);
    assert.equal(result.value, null);
  });

  it("budgetFit never falls when the budget rises (monotonic)", () => {
    let previous = -1;
    for (let budget = 40000; budget <= 200000; budget += 2500) {
      const { value } = budgetFit(metrics({ costs: { total: 60000 }, budget }));
      assert.ok(value >= previous, `budget ${budget}`);
      previous = value;
    }
  });

  it("timeEfficiency: 12 hours in 4 days is 25 % of 48 usable hours, so 1 - 0.25 / 0.6", () => {
    assert.equal(timeEfficiency(metrics({ travelHours: 12 })).value, 0.583);
    assert.equal(timeEfficiency(metrics({ travelHours: 0 })).value, 1);
    assert.equal(timeEfficiency(metrics({ travelHours: 29 })).value, 0);
  });

  it("interestMatch: share of the chosen interests with an activity", () => {
    assert.equal(interestMatch(metrics({ wantedInterests: ["a", "b", "c"], matchedInterests: ["a", "b"] })).value, 0.667);
    assert.equal(interestMatch(metrics({ wantedInterests: [], matchedInterests: [] })).applies, false);
  });

  it("comfortFit: the average of pace, intensity and longest leg", () => {
    assert.equal(comfortFit(metrics()).value, 1);
    // pace 1 vs 2 -> 0.5; hardest above the setting -> 0; 12 h leg -> 0.5; mean 1/3
    const tired = comfortFit(metrics({ activitiesPerDay: 1, hardestRank: 2, allowedRank: 1, longestLegHours: 12 }));
    assert.equal(tired.value, 0.333);
  });

  it("dataQuality: share of verified inputs, and not applicable with none", () => {
    assert.equal(dataQuality(metrics({ inputs: { total: 6, verified: 3 } })).value, 0.5);
    assert.equal(dataQuality(metrics({ inputs: { total: 0, verified: 0 } })).applies, false);
  });

  it("season and risk are not applicable without their data, never counted as good", () => {
    assert.equal(seasonFit(metrics()).applies, false);
    assert.equal(riskPenalty(metrics()).applies, false);
    assert.equal(seasonFit(metrics()).value, null);
  });

  it("seasonFit: share of days in the usual best season (3 of 4 days = 0.75)", () => {
    assert.equal(seasonFit(metrics({ season: { judgedDays: 4, inSeasonDays: 3 } })).value, 0.75);
    assert.equal(seasonFit(metrics({ season: { judgedDays: 0, inSeasonDays: 0 } })).applies, false);
  });

  it("riskPenalty: low 1, moderate 0.75, high 0.4, severe 0", () => {
    const value = (riskClass) => riskPenalty(metrics({ risk: { riskClass, violations: [] } })).value;
    assert.deepEqual(["low", "moderate", "high", "severe"].map(value), [1, 0.75, 0.4, 0]);
  });
});

describe("hard and soft rules", () => {
  it("a neutral plan breaks nothing", () => {
    assert.deepEqual(codes(metrics()), []);
    assert.equal(classify(findViolations(metrics())), "feasible");
  });

  it("OVER_BUDGET is infeasible one rupee over, and fine at the budget", () => {
    assert.ok(codes(metrics({ costs: { total: 100001 } })).includes("OVER_BUDGET"));
    assert.ok(!codes(metrics({ costs: { total: 100000 } })).includes("OVER_BUDGET"));
    assert.equal(classify(findViolations(metrics({ costs: { total: 100001 } }))), "infeasible");
  });

  it("NO_TIME_FOR_ACTIVITIES at 80 % of usable time, TOO_MUCH_TRAVEL just under it", () => {
    // 1 day = 12 usable hours: 9.6 h is 80 %.
    assert.ok(codes(metrics({ days: 1, travelHours: 9.6 })).includes("NO_TIME_FOR_ACTIVITIES"));
    const under = codes(metrics({ days: 1, travelHours: 9.5 }));
    assert.ok(!under.includes("NO_TIME_FOR_ACTIVITIES"));
    assert.ok(under.includes("TOO_MUCH_TRAVEL"));
  });

  it("TOO_MUCH_TRAVEL starts above 40 % and not at it", () => {
    assert.ok(!codes(metrics({ days: 1, travelHours: 4.8 })).includes("TOO_MUCH_TRAVEL"));
    assert.ok(codes(metrics({ days: 1, travelHours: 4.9 })).includes("TOO_MUCH_TRAVEL"));
  });

  it("INTENSITY_ABOVE_SETTING is less suitable, not infeasible", () => {
    const violations = findViolations(metrics({ hardestRank: 2, allowedRank: 1 }));
    assert.deepEqual(violations.map((v) => v.code), ["INTENSITY_ABOVE_SETTING"]);
    assert.equal(classify(violations), "less-suitable");
  });

  it("LOW_INTEREST_MATCH below half, not at half", () => {
    assert.ok(!codes(metrics({ wantedInterests: ["a", "b"], matchedInterests: ["a"] })).includes("LOW_INTEREST_MATCH"));
    assert.ok(codes(metrics({ wantedInterests: ["a", "b", "c"], matchedInterests: ["a"] })).includes("LOW_INTEREST_MATCH"));
  });

  it("LONG_LEG_FOR_RELAXED_PACE only for a relaxed pace over 8 hours", () => {
    assert.ok(codes(metrics({ paceId: "relaxed", longestLegHours: 8.5 })).includes("LONG_LEG_FOR_RELAXED_PACE"));
    assert.ok(!codes(metrics({ paceId: "relaxed", longestLegHours: 8 })).includes("LONG_LEG_FOR_RELAXED_PACE"));
    assert.ok(!codes(metrics({ paceId: "balanced", longestLegHours: 12 })).includes("LONG_LEG_FOR_RELAXED_PACE"));
  });

  it("every threshold and preset is frozen", () => {
    assert.ok(Object.isFrozen(THRESHOLDS));
    assert.ok(Object.isFrozen(PRESETS.balanced));
    assert.throws(() => {
      "use strict";
      THRESHOLDS.travel.hardAt = 1;
    });
  });
});

// Ten sample trips and the class each must get. Reviewed by the project owner
// (see the Phase 4 report); a change here means a change in the rules.
const base = validInput();
const prefs = (extra) => ({ ...base.preferences, ...extra });
const FIXTURE = [
  { name: "Pokhara, 4 days, comfortable budget", input: { budgetTotal: 60000 }, expected: "feasible" },
  { name: "Pokhara, very high budget", input: { budgetTotal: 300000 }, expected: "feasible" },
  { name: "Pokhara, budget too small", input: { budgetTotal: 20000 }, expected: "infeasible", code: "OVER_BUDGET" },
  { name: "Pokhara and Chitwan, 6 days", input: { destinationIds: ["pokhara", "chitwan"], returnDate: "2027-03-15", budgetTotal: 150000 }, expected: "feasible" },
  { name: "Pokhara, packed pace, 6 days", input: { returnDate: "2027-03-15", budgetTotal: 120000, preferences: prefs({ pace: "packed" }) }, expected: "feasible" },
  { name: "Pokhara by flight", input: { budgetTotal: 80000, preferences: prefs({ transport: "flight" }) }, expected: "feasible" },
  { name: "Everest region, interests do not fit", input: { destinationIds: ["everest-region"], budgetTotal: 200000 }, expected: "less-suitable", code: "LOW_INTEREST_MATCH" },
  { name: "Chitwan only", input: { destinationIds: ["chitwan"], budgetTotal: 80000 }, expected: "less-suitable", code: "LOW_INTEREST_MATCH" },
  { name: "Four far destinations in 4 days", input: { destinationIds: ["ilam", "mustang", "lumbini", "everest-region"], budgetTotal: 400000 }, expected: "infeasible", code: "NO_TIME_FOR_ACTIVITIES" },
  { name: "Ilam, relaxed pace", input: { destinationIds: ["ilam"], preferences: prefs({ pace: "relaxed" }) }, expected: "infeasible", code: "LONG_LEG_FOR_RELAXED_PACE" },
];

const planFor = (input) => generateTrip(catalog, { ...base, ...input }, { today: TODAY, fitBudget: false });

describe("ten sample trips get the expected class", () => {
  for (const item of FIXTURE) {
    it(item.name, () => {
      const result = scoreTrip(catalog, planFor(item.input));
      assert.equal(result.classification, item.expected);
      if (item.code) assert.ok(result.violations.some((violation) => violation.code === item.code), item.code);
      if (item.expected === "infeasible") assert.equal(result.score, 0);
      else assert.ok(result.score > 0 && result.score <= 100);
    });
  }
});

describe("scoreTrip", () => {
  const trip = planFor({ budgetTotal: 60000 });

  it("is deterministic: 100 runs give an identical result", () => {
    const first = JSON.stringify(scoreTrip(catalog, trip));
    for (let run = 0; run < 100; run += 1) assert.equal(JSON.stringify(scoreTrip(catalog, trip)), first);
  });

  it("does not change the trip", () => {
    const before = JSON.stringify(trip);
    scoreTrip(catalog, trip);
    assert.equal(JSON.stringify(trip), before);
  });

  it("scores every component that has data, within 0..100", () => {
    const result = scoreTrip(catalog, trip);
    assert.equal(result.components.seasonFit.applies, true);
    assert.equal(result.components.riskPenalty.applies, true);
    assert.ok(result.score >= 0 && result.score <= 100);
  });

  it("always says that the data are estimates", () => {
    const result = scoreTrip(catalog, trip);
    assert.ok(result.dataNotes.some((note) => /estimates/.test(note)));
    assert.ok(result.dataNotes.some((note) => /not a verified or best-possible/.test(note)));
    assert.ok(result.explanation.length >= 3);
  });

  it("a priority changes the weights and so the score, not the class", () => {
    const balanced = scoreTrip(catalog, trip, { priority: "balanced" });
    const interests = scoreTrip(catalog, trip, { priority: "interests" });
    assert.notEqual(balanced.score, interests.score);
    assert.equal(balanced.classification, interests.classification);
    assert.equal(interests.priority, "interests");
  });

  it("an unknown priority falls back to balanced", () => {
    assert.equal(scoreTrip(catalog, trip, { priority: "nonsense" }).priority, "balanced");
  });

  it("travellers can choose four priorities, all with weights", () => {
    assert.deepEqual([...TRAVELLER_PRIORITIES], ["balanced", "budget", "comfort", "interests"]);
    for (const name of TRAVELLER_PRIORITIES) assert.ok(PRESETS[name]);
  });

  it("classifyTrip agrees with scoreTrip", () => {
    for (const item of FIXTURE) {
      const plan = planFor(item.input);
      assert.equal(classifyTrip(catalog, plan).classification, scoreTrip(catalog, plan).classification);
    }
  });

  it("summarizeScore keeps the class, score, reasons and data notes", () => {
    const summary = summarizeScore(scoreTrip(catalog, trip));
    assert.deepEqual(Object.keys(summary).sort(), ["classification", "dataNotes", "explanation", "priority", "priorityLabel", "score", "violations"]);
  });
});

describe("rankTrips", () => {
  it("puts feasible before less suitable before infeasible, then by score", () => {
    const trips = FIXTURE.map((item) => planFor(item.input));
    const ranked = rankTrips(catalog, trips);
    const order = ["feasible", "less-suitable", "infeasible"];
    for (let index = 1; index < ranked.length; index += 1) {
      const a = ranked[index - 1].result;
      const b = ranked[index].result;
      const byClass = order.indexOf(a.classification) - order.indexOf(b.classification);
      assert.ok(byClass < 0 || (byClass === 0 && a.score >= b.score));
    }
    assert.equal(ranked.length, trips.length);
  });

  it("keeps the input order for equal plans", () => {
    const plan = planFor({ budgetTotal: 60000 });
    const a = { ...plan, title: "A" };
    const b = { ...plan, title: "B" };
    assert.deepEqual(rankTrips(catalog, [a, b]).map((item) => item.trip.title), ["A", "B"]);
    assert.deepEqual(rankTrips(catalog, [b, a]).map((item) => item.trip.title), ["B", "A"]);
  });
});
