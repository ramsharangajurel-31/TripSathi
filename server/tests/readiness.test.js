import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CONFIRMATION_KEYS, READINESS_RULES, buildReadiness } from "../src/services/readiness.js";
import { dueReminders } from "../src/services/reminders.js";

const TODAY = "2027-03-10";
const trip = (overrides = {}) => ({ departureDate: "2027-03-20", returnDate: "2027-03-23", budget: { total: 50000 }, ...overrides });
const fit = (overrides = {}) => ({ classification: "feasible", riskClass: "low", permits: [], ...overrides });
const ALL = CONFIRMATION_KEYS;

const run = (overrides = {}) =>
  buildReadiness({
    trip: trip(),
    today: TODAY,
    costs: { total: 40000 },
    feasibility: fit(),
    checklist: [{ id: "a", done: true }],
    expenses: [],
    confirmed: ALL,
    weather: null,
    ...overrides,
  });
const item = (result, key) => result.items.find((entry) => entry.key === key);

describe("trip readiness", () => {
  it("is ready when everything we can check is done", () => {
    const result = run();
    assert.equal(result.status, "ready");
    assert.equal(result.counts.attention, 0);
    assert.equal(result.counts.todo, 0);
    assert.equal(result.daysAway, 10);
    assert.match(item(result, "dates").reason, /10 days/);
  });

  it("has no number score", () => {
    assert.equal("score" in run(), false);
  });

  it("is over once the trip has ended", () => {
    const result = run({ trip: trip({ returnDate: "2027-03-09" }) });
    assert.equal(result.status, "over");
    assert.deepEqual(result.items, []);
  });

  it("an unopened packing list is a todo; open items are a todo far away and attention close to leaving", () => {
    assert.equal(item(run({ checklist: undefined }), "packing").status, "todo");

    const list = [{ id: "a", done: true }, { id: "b", done: false }, { id: "c", done: false }];
    assert.equal(item(run({ checklist: list }), "packing").status, "todo");
    assert.match(item(run({ checklist: list }), "packing").reason, /2 items still open out of 3/);

    const near = run({ checklist: list, trip: trip({ departureDate: "2027-03-13" }) }); // 3 days away: the boundary
    assert.equal(item(near, "packing").status, "attention");
    const justOutside = run({ checklist: list, trip: trip({ departureDate: "2027-03-14" }) }); // 4 days
    assert.equal(item(justOutside, "packing").status, "todo");
  });

  it("rates plan fit and risk", () => {
    assert.equal(item(run({ feasibility: fit({ classification: "infeasible" }) }), "plan-fit").status, "attention");
    assert.equal(item(run({ feasibility: fit({ classification: "less-suitable" }) }), "plan-fit").status, "todo");
    assert.equal(item(run({ feasibility: fit({ riskClass: "moderate" }) }), "risk").status, "todo");
    assert.equal(item(run({ feasibility: fit({ riskClass: "high" }) }), "risk").status, "attention");
    assert.equal(item(run({ feasibility: fit({ riskClass: "severe" }) }), "risk").status, "attention");
    assert.equal(run({ feasibility: fit({ riskClass: "high" }) }).status, "not-ready");
  });

  it("compares the plan cost with the budget: equal is fine, one rupee over is attention", () => {
    assert.equal(item(run({ costs: { total: 50000 } }), "budget").status, "ready");
    assert.equal(item(run({ costs: { total: 50001 } }), "budget").status, "attention");
  });

  it("asks for permits to be ticked on the packing list", () => {
    const permits = [{ name: "TIMS card", destination: "Langtang" }];
    const none = run({ feasibility: fit({ permits }), checklist: [{ id: "a", done: true }] });
    assert.equal(item(none, "permits").status, "todo");
    assert.match(item(none, "permits").reason, /TIMS card/);

    const open = run({ feasibility: fit({ permits }), checklist: [{ id: "trek-permits", done: false }] });
    assert.equal(item(open, "permits").status, "todo");

    const done = run({ feasibility: fit({ permits }), checklist: [{ id: "trek-permits", done: true }] });
    assert.equal(item(done, "permits").status, "ready");

    assert.equal(item(run(), "permits").status, "ready");
    assert.ok(READINESS_RULES.PERMIT_ITEM_IDS.includes("trek-permits"));
  });

  it("weather: unknown is info and never blocks; a poor day needs attention", () => {
    assert.equal(item(run(), "weather").status, "info");
    assert.equal(run().status, "ready");

    const empty = run({ weather: { days: [{ date: "2027-03-20", rating: null }] } });
    assert.equal(item(empty, "weather").status, "info");

    const good = run({ weather: { days: [{ date: "d1", rating: "good" }, { date: "d2", rating: "caution" }] } });
    assert.equal(item(good, "weather").status, "ready");

    const poor = run({ weather: { days: [{ date: "d1", rating: "poor" }, { date: "d2", rating: "good" }] } });
    assert.equal(item(poor, "weather").status, "attention");
    assert.match(item(poor, "weather").reason, /1 day with poor weather/);
  });

  it("spending: shown only when there is some; 90% is a todo, over 100% needs attention", () => {
    assert.equal(item(run(), "spending"), undefined);
    assert.equal(item(run({ expenses: [{ amount: 44999 }] }), "spending").status, "ready");
    assert.equal(item(run({ expenses: [{ amount: 45000 }] }), "spending").status, "todo");
    assert.equal(item(run({ expenses: [{ amount: 50000 }] }), "spending").status, "todo");
    assert.equal(item(run({ expenses: [{ amount: 50001 }] }), "spending").status, "attention");
  });

  it("self-declared items are marked as not verified", () => {
    const result = run({ confirmed: ["transport"] });
    assert.equal(item(result, "confirm-transport").status, "ready");
    assert.equal(item(result, "confirm-stay").status, "todo");
    assert.equal(item(result, "confirm-stay").self, true);
    assert.match(item(result, "confirm-transport").reason, /cannot check/);
  });

  it("overall: up to 2 todo is almost, 3 is not ready, any attention is not ready", () => {
    assert.equal(run({ confirmed: ALL.slice(0, 3) }).status, "almost"); // 1 todo
    assert.equal(run({ confirmed: ALL.slice(0, 2) }).status, "almost"); // 2 todo
    assert.equal(run({ confirmed: ALL.slice(0, 1) }).status, "not-ready"); // 3 todo
    assert.equal(run({ costs: { total: 99999 } }).status, "not-ready");
    assert.match(run({ confirmed: ALL.slice(0, 3) }).summary, /Almost ready: 1 thing left/);
  });

  it("an unknown confirmation key is ignored, and a trip in progress reads as under way", () => {
    const result = run({ confirmed: [...ALL, "nonsense"], trip: trip({ departureDate: "2027-03-09", returnDate: "2027-03-12" }) });
    assert.equal(result.status, "ready");
    assert.match(item(result, "dates").reason, /under way/);
  });
});

describe("readiness reminder", () => {
  const near = { id: "t", title: "Pokhara", departureDate: "2027-03-13", returnDate: "2027-03-15", budget: { total: 1000 } };

  it("fires only when not ready, within 3 days", () => {
    const keys = (value, today = TODAY) => dueReminders(value, today).map((entry) => entry.key);
    assert.ok(keys({ ...near, readinessStatus: "not-ready" }).includes("readiness-3"));
    assert.ok(!keys({ ...near, readinessStatus: "almost" }).includes("readiness-3"));
    assert.ok(!keys({ ...near, readinessStatus: "ready" }).includes("readiness-3"));
    assert.ok(!keys({ ...near, readinessStatus: undefined }).includes("readiness-3"));
    assert.ok(!keys({ ...near, departureDate: "2027-03-14", returnDate: "2027-03-16", readinessStatus: "not-ready" }).includes("readiness-3"));
  });
});
