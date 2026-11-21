import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { describe, it } from "node:test";

import { getTripCosts } from "../src/services/planner/costs.js";
import { generateTrip } from "../src/services/planner/generator.js";
import { EditError, applyEdit, pickEditable } from "../src/services/tripEdit.js";
import { TODAY, validInput } from "./support/plannerInput.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

const catalog = loadSeedCatalog();
const plan = generateTrip(catalog, validInput(), { today: TODAY }); // 4 days in Pokhara, NPR 36,225
const costsAfter = (next) => getTripCosts({ ...plan, ...next });
const counter = () => {
  let n = 0;
  return () => `new-${++n}`;
};
const boating = plan.days[1].slots.afternoon[0];

describe("applying an edit", () => {
  it("changes only what was asked for, and never touches the trip it was given", () => {
    const snapshot = JSON.parse(JSON.stringify(plan));
    const next = applyEdit(plan, { title: "Lake break", adults: 2, children: 1, budgetTotal: 30000, notes: "Bring a hat" });

    assert.equal(next.title, "Lake break");
    assert.deepEqual(next.travelers, { adults: 2, children: 1 });
    assert.deepEqual(next.budget, { total: 30000, category: "budget" });
    assert.equal(next.notes, "Bring a hat");
    assert.equal(next.departureDate, plan.departureDate);
    assert.deepEqual(next.days, plan.days);
    assert.deepEqual(plan, snapshot);
  });

  it("moves the whole trip when the departure date changes, keeping its length", () => {
    const next = applyEdit(plan, { departureDate: "2027-06-01" });

    assert.equal(next.departureDate, "2027-06-01");
    assert.equal(next.returnDate, "2027-06-04"); // still 4 days
    assert.deepEqual(next.days, plan.days);

    assert.throws(
      () => applyEdit(plan, { departureDate: "2027-02-31" }),
      (error) => error instanceof EditError && error.details[0].field === "departureDate"
    );
  });

  it("clears a note with an empty text, and keeps it when nothing is sent", () => {
    assert.equal(applyEdit({ ...plan, notes: "Old note" }, { notes: "" }).notes, "");
    assert.equal(applyEdit({ ...plan, notes: "Old note" }, { title: "Another" }).notes, "Old note");
  });

  it("must list every day, in order, by id", () => {
    const ids = plan.days.map((day) => ({ id: day.id }));
    const bad = [
      ids.slice(0, 3), // a day is missing
      [...ids, { id: "d5" }], // a day is added
      [ids[1], ids[0], ids[2], ids[3]], // wrong order
      ids.map((day, index) => (index === 2 ? { id: "elsewhere" } : day)), // unknown id
    ];

    for (const days of bad) {
      assert.throws(
        () => applyEdit(plan, { days }),
        (error) => error instanceof EditError && error.details[0].field === "days",
        JSON.stringify(days.map((day) => day.id))
      );
    }
    assert.doesNotThrow(() => applyEdit(plan, { days: ids }));
  });

  it("replaces a slot that is sent, keeps slots that are left out, and clears with an empty list", () => {
    const edit = {
      days: plan.days.map((day) =>
        day.id === "d2"
          ? { id: day.id, notes: "Take the first boat", slots: { afternoon: [] } }
          : { id: day.id }
      ),
    };
    const next = applyEdit(plan, edit);

    assert.deepEqual(next.days[1].slots.afternoon, []); // cleared
    assert.deepEqual(next.days[1].slots.morning, plan.days[1].slots.morning); // left out: kept
    assert.equal(next.days[1].notes, "Take the first boat");
    assert.deepEqual(next.days[0], plan.days[0]);

    // The planner's own lines are untouched.
    for (const key of ["title", "transport", "accommodation", "food", "destinationId", "dayNumber"]) {
      assert.deepEqual(next.days[1][key], plan.days[1][key], key);
    }
  });

  it("gives new activities an id and a default note, and keeps ids that were sent", () => {
    const edit = {
      days: plan.days.map((day) =>
        day.id === "d1"
          ? {
              id: day.id,
              slots: {
                morning: [
                  { name: "Local walk", category: "culture", costPerPerson: 200, durationHours: 1 },
                  { id: "mine-1", activityId: "x:y", name: "Own thing", category: "food", costPerPerson: 0 },
                ],
              },
            }
          : { id: day.id }
      ),
    };
    const [added, kept] = applyEdit(plan, edit, counter()).days[0].slots.morning;

    assert.deepEqual(added, { id: "new-1", activityId: null, name: "Local walk", category: "culture", durationHours: 1, costPerPerson: 200, notes: "" });
    assert.deepEqual(kept, { id: "mine-1", activityId: "x:y", name: "Own thing", category: "food", costPerPerson: 0, notes: "" });
    assert.equal("durationHours" in kept, false);
  });

  it("can move an activity to another day by giving it the same id there", () => {
    const moved = { ...boating };
    const edit = {
      days: plan.days.map((day) => {
        if (day.id === "d2") return { id: day.id, slots: { afternoon: [] } };
        if (day.id === "d4") return { id: day.id, slots: { morning: [moved] } };
        return { id: day.id };
      }),
    };
    const next = applyEdit(plan, edit);

    assert.equal(next.days[1].slots.afternoon.length, 0);
    assert.equal(next.days[3].slots.morning[0].id, boating.id);
    assert.equal(costsAfter(next).total, 36225); // moving costs nothing
  });

  it("the costs follow the edit: removing the boating, or a smaller group", () => {
    const withoutBoating = applyEdit(plan, {
      days: plan.days.map((day) => (day.id === "d2" ? { id: day.id, slots: { afternoon: [] } } : { id: day.id })),
    });
    assert.equal(costsAfter(withoutBoating).total, 33705);

    const smaller = applyEdit(plan, { adults: 2, budgetTotal: 30000 });
    assert.equal(costsAfter(smaller).total, 24150);
    assert.equal(costsAfter(smaller).remaining, 5850);
  });

  it("recognises an edit that changes nothing", () => {
    const before = pickEditable(plan);

    assert.deepEqual(applyEdit(plan, {}), before);
    assert.equal(isDeepStrictEqual(applyEdit(plan, { title: plan.title, adults: 3, notes: "" }), before), true);
    assert.equal(isDeepStrictEqual(applyEdit(plan, { days: plan.days.map((day) => ({ id: day.id, slots: day.slots })) }), before), true);
    assert.equal(isDeepStrictEqual(applyEdit(plan, { title: "Different" }), before), false);
  });
});