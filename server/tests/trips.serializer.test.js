import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { generateTrip } from "../src/services/planner/generator.js";
import { serializePlan } from "../src/services/tripSerializer.js";
import { TODAY, validInput } from "./support/plannerInput.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

const catalog = loadSeedCatalog();

describe("serializing a plan that is not stored", () => {
  it("adds the server's costs and duration, and the warnings as plain strings", () => {
    const plan = generateTrip(catalog, validInput({ budgetTotal: 33000 }), { today: TODAY });
    const view = serializePlan(plan);

    assert.equal(view.costs.total, 31500);
    assert.equal(view.durationDays, 4);
    assert.equal(view.warnings[0].code, "ACTIVITIES_REMOVED");
    assert.deepEqual(view.generationNotes, view.warnings.map((warning) => warning.message));
    assert.equal(view.days.length, 4);
  });

  it("copies only the plan's own fields, so internal fields cannot leak", () => {
    const plan = generateTrip(catalog, validInput(), { today: TODAY });
    const leaky = { ...plan, _id: "x", user: "someone", version: 9, passwordHash: "secret", __v: 0 };
    const view = serializePlan(leaky);

    for (const key of ["_id", "user", "version", "passwordHash", "__v"]) assert.equal(key in view, false, key);
    assert.equal(view.title, "4-day Pokhara trip");
    assert.deepEqual(view.warnings, []);
  });
});