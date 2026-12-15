import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createCatalog } from "../src/services/planner/catalog.js";
import { SAMPLE_TRIPS, buildSamplePlans } from "../src/services/sampleTrips.service.js";
import { TODAY } from "./support/plannerInput.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

describe("example trips for the home page", () => {
  const catalog = loadSeedCatalog();
  const plans = buildSamplePlans(catalog, TODAY);

  it("plans every example with the real planner", () => {
    assert.equal(plans.length, SAMPLE_TRIPS.length);
    assert.deepEqual(
      plans.map((plan) => plan.id),
      SAMPLE_TRIPS.map((sample) => sample.id)
    );
  });

  it("the Pokhara example reproduces the verified total of NPR 36,225", () => {
    const pokhara = plans.find((plan) => plan.id === "pokhara-4-days");
    assert.equal(pokhara.total, 36225);
    assert.equal(pokhara.remaining, 8775);
    assert.equal(pokhara.withinBudget, true);
    assert.equal(pokhara.durationDays, 4);
    assert.equal(pokhara.days.length, 4);
    assert.equal(pokhara.days[0].title, "Arrive in Pokhara");
  });

  it("every example has days with titles and activities, and a total that adds up", () => {
    for (const plan of plans) {
      assert.equal(plan.days.length, plan.durationDays);
      assert.ok(plan.days.every((day) => day.title && Array.isArray(day.activities)));
      assert.ok(plan.days.some((day) => day.activities.length > 0));
      assert.equal(plan.total + plan.remaining, plan.budget);
      assert.ok(Number.isInteger(plan.total) && plan.total > 0);
    }
  });

  it("returns only plain data (nothing from the planner that the page should not see)", () => {
    for (const plan of plans) {
      assert.deepEqual(Object.keys(plan).sort(), [
        "adults",
        "budget",
        "budgetCategory",
        "children",
        "days",
        "destinationIds",
        "durationDays",
        "headline",
        "id",
        "interests",
        "perPerson",
        "remaining",
        "title",
        "total",
        "withinBudget",
      ]);
    }
  });

  it("leaves out an example whose destination is not in the catalog, without failing", () => {
    const withoutChitwan = createCatalog({
      destinations: catalog.destinations.filter((destination) => destination.slug !== "chitwan"),
      activities: catalog.activities,
    });
    const fewer = buildSamplePlans(withoutChitwan, TODAY);
    assert.deepEqual(
      fewer.map((plan) => plan.id),
      ["pokhara-4-days", "kathmandu-3-days"]
    );
  });
});
