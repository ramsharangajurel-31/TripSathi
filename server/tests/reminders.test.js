import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { departureStep, dueReminders } from "../src/services/reminders.js";

const TODAY = "2027-03-10";
const trip = (overrides = {}) => ({
  id: "t1",
  title: "Pokhara trip",
  departureDate: "2027-03-20",
  returnDate: "2027-03-23",
  budget: { total: 50000 },
  ...overrides,
});
const keys = (list) => list.map((item) => item.key);

describe("trip reminders", () => {
  it("picks the step that fits the days left", () => {
    assert.equal(departureStep(10), null);
    assert.equal(departureStep(7), 7);
    assert.equal(departureStep(5), 7);
    assert.equal(departureStep(3), 3);
    assert.equal(departureStep(2), 3);
    assert.equal(departureStep(1), 1);
    assert.equal(departureStep(0), 0);
    assert.equal(departureStep(-1), null);
  });

  it("says nothing when the trip is more than a week away", () => {
    assert.deepEqual(dueReminders(trip(), TODAY), []);
  });

  it("sends only the closest departure reminder", () => {
    assert.deepEqual(keys(dueReminders(trip({ departureDate: "2027-03-12", returnDate: "2027-03-15" }), TODAY)), ["depart-3"]);
    assert.deepEqual(keys(dueReminders(trip({ departureDate: "2027-03-17", returnDate: "2027-03-19" }), TODAY)), ["depart-7"]);
  });

  it("says the number of days in the title", () => {
    const [reminder] = dueReminders(trip({ departureDate: "2027-03-12", returnDate: "2027-03-15" }), TODAY);
    assert.match(reminder.title, /starts in 2 days/);
    const [tomorrow] = dueReminders(trip({ departureDate: "2027-03-11", returnDate: "2027-03-13" }), TODAY);
    assert.match(tomorrow.title, /starts in 1 day$/);
    const [today] = dueReminders(trip({ departureDate: TODAY, returnDate: "2027-03-12" }), TODAY);
    assert.match(today.title, /starts today/);
  });

  it("asks about the packing list only when it exists and is not finished", () => {
    const soon = { departureDate: "2027-03-12", returnDate: "2027-03-15" };
    const items = [{ done: true }, { done: false }, { done: false }];

    assert.ok(keys(dueReminders(trip({ ...soon, checklist: items }), TODAY)).includes("checklist-3"));
    assert.ok(!keys(dueReminders(trip(soon), TODAY)).includes("checklist-3"));
    assert.ok(!keys(dueReminders(trip({ ...soon, checklist: [{ done: true }] }), TODAY)).includes("checklist-3"));
    assert.ok(!keys(dueReminders(trip({ ...soon, departureDate: "2027-03-17", returnDate: "2027-03-19", checklist: items }), TODAY)).includes("checklist-3"));
  });

  it("warns near and over the budget", () => {
    const spend = (amount) => trip({ expenses: [{ amount }] });
    assert.deepEqual(dueReminders(spend(44999), TODAY), []);
    assert.deepEqual(keys(dueReminders(spend(45000), TODAY)), ["spend-near"]);
    assert.deepEqual(keys(dueReminders(spend(50000), TODAY)), ["spend-near"]);
    assert.deepEqual(keys(dueReminders(spend(50001), TODAY)), ["spend-over"]);
  });

  it("does not remind about leaving once the trip is over, but still warns about spending", () => {
    const finished = trip({ departureDate: "2027-03-01", returnDate: "2027-03-05", expenses: [{ amount: 60000 }] });
    assert.deepEqual(keys(dueReminders(finished, TODAY)), ["spend-over"]);
  });
});
