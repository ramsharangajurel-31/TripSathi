import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createTripBody,
  savedBody,
  tripIdParams,
  tripListQuery,
  updateTripBody,
} from "../src/validators/trips.js";

const item = (changes = {}) => ({ name: "Local walk", category: "culture", costPerPerson: 200, ...changes });
const edit = (changes) => ({ baseVersion: 1, ...changes });

describe("trip creation input", () => {
  it("accepts requirements and an empty body (the planner reports what is missing)", () => {
    const good = createTripBody.safeParse({
      startingLocation: "Kathmandu",
      destinationIds: ["pokhara"],
      departureDate: "2027-03-10",
      returnDate: "2027-03-13",
      adults: 3,
      budgetTotal: 45000,
      interests: ["nature"],
      preferences: { pace: "balanced" },
    });
    assert.equal(good.success, true);
    assert.equal(createTripBody.safeParse({}).success, true);
  });

  it("rejects fields a user must not set, and wrong types or sizes", () => {
    for (const extra of [{ user: "x" }, { saved: true }, { days: [] }, { id: "x" }, { version: 5 }, { status: "completed" }, { warnings: [] }]) {
      assert.equal(createTripBody.safeParse(extra).success, false, JSON.stringify(extra));
    }
    assert.equal(createTripBody.safeParse({ preferences: { role: "admin" } }).success, false);

    for (const bad of [{ adults: "3" }, { budgetTotal: "45000" }, { destinationIds: "pokhara" }, { description: "a".repeat(501) }, { interests: Array(31).fill("nature") }]) {
      assert.equal(createTripBody.safeParse(bad).success, false, JSON.stringify(bad));
    }
  });
});

describe("trip edit input", () => {
  it("accepts a partial edit with the version it is based on", () => {
    const good = updateTripBody.safeParse(
      edit({
        title: "  New title ",
        departureDate: "2027-06-01",
        adults: 2,
        children: 1,
        budgetTotal: 30000,
        notes: "Remember the charger",
        days: [{ id: "d1", notes: "Early start", slots: { morning: [item()], afternoon: [] } }, { id: "d2" }],
      })
    );

    assert.equal(good.success, true);
    assert.equal(good.data.title, "New title");
  });

  it("needs baseVersion and at least one change", () => {
    assert.equal(updateTripBody.safeParse({ title: "New title" }).success, false);
    assert.equal(updateTripBody.safeParse({ baseVersion: 1 }).success, false);
    assert.equal(updateTripBody.safeParse({ baseVersion: 0, title: "New title" }).success, false);
    assert.equal(updateTripBody.safeParse({ baseVersion: 1.5, title: "New title" }).success, false);
  });

  it("rejects every field an edit must not carry", () => {
    for (const forbidden of [
      { user: "x" }, { userId: "x" }, { version: 9 }, { saved: true }, { returnDate: "2027-06-04" },
      { destinationIds: ["chitwan"] }, { preferences: {} }, { warnings: [] }, { editedAt: "2027-01-01" },
    ]) {
      assert.equal(updateTripBody.safeParse(edit({ title: "New title", ...forbidden })).success, false, JSON.stringify(forbidden));
    }
  });

  it("only lets a day carry its id, note and activities", () => {
    for (const day of [
      { id: "d1", title: "Hacked" },
      { id: "d1", destinationId: "chitwan" },
      { id: "d1", transport: { label: "Free", costPerPerson: 0 } },
      { id: "d1", dayNumber: 5 },
      { id: "d1", slots: { midnight: [] } },
    ]) {
      assert.equal(updateTripBody.safeParse(edit({ days: [day] })).success, false, JSON.stringify(day));
    }
  });

  it("checks each activity", () => {
    const check = (changes) => updateTripBody.safeParse(edit({ days: [{ id: "d1", slots: { morning: [item(changes)] } }] })).success;

    assert.equal(check({}), true);
    assert.equal(check({ costPerPerson: 0 }), true);
    for (const bad of [{ costPerPerson: -1 }, { costPerPerson: 10.5 }, { name: "x" }, { category: "sports" }, { durationHours: 0 }, { durationHours: 25 }, { userId: "x" }, { id: "has space" }, { activityId: "bad id!" }]) {
      assert.equal(check(bad), false, JSON.stringify(bad));
    }

    const crowded = Array.from({ length: 7 }, (_, index) => item({ id: `i-${index}` }));
    assert.equal(updateTripBody.safeParse(edit({ days: [{ id: "d1", slots: { morning: crowded } }] })).success, false);
  });
});

describe("other trip input", () => {
  it("the saved flag must be a real boolean", () => {
    assert.equal(savedBody.safeParse({ saved: true }).success, true);
    for (const bad of [{ saved: "yes" }, { saved: 1 }, {}, { saved: true, extra: 1 }]) {
      assert.equal(savedBody.safeParse(bad).success, false, JSON.stringify(bad));
    }
  });

  it("any text is accepted as a trip id (the service answers 404)", () => {
    assert.equal(tripIdParams.safeParse({ id: "not-an-id" }).success, true);
    assert.equal(tripIdParams.safeParse({ id: "" }).success, false);
    assert.equal(tripIdParams.safeParse({ id: "x".repeat(101) }).success, false);
  });

  it("the list query accepts its filters and sorts, and nothing else", () => {
    const good = tripListQuery.safeParse({ saved: "true", status: "ongoing", q: "pok", sort: "-cost", page: "2", limit: "5" });
    assert.equal(good.success, true);
    assert.equal(good.data.saved, true);

    for (const bad of [{ status: "late" }, { sort: "cheapest" }, { saved: "maybe" }, { user: "x" }, { q: "a" }, { limit: "1000" }]) {
      assert.equal(tripListQuery.safeParse(bad).success, false, JSON.stringify(bad));
    }
  });
});