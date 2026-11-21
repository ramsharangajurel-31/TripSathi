
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  compareTrips,
  getTripMetrics,
} from "../src/services/planner/compare.js";

import { buildSampleTrips } from "./support/sampleTrips.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

const catalog = loadSeedCatalog();

const { pokhara, chitwan, kathmandu } =
  buildSampleTrips(catalog);

const clone = (value) => JSON.parse(JSON.stringify(value));

// ==========================================================================
// COMPARISON: POKHARA AND CHITWAN
// ==========================================================================

describe("comparison: Pokhara getaway and Chitwan family safari", () => {
  const result = compareTrips(catalog, pokhara, chitwan);

  it("writes the summary in plain language", () => {
    assert.deepEqual(result.insights, [
      '"Pokhara getaway with friends" costs NPR 33,075 less in total and NPR 5,250 less per person.',
      '"Pokhara getaway with friends" is 1 day longer.',
      '"Chitwan family safari" is over its budget by NPR 4,300, while "Pokhara getaway with friends" is within its budget.',
      '"Pokhara getaway with friends" involves about 2 hours more travel between cities.',
    ]);
  });

  it("says which trip is better on cost and remaining budget only", () => {
    assert.deepEqual(result.better, {
      total: "a",
      perPerson: "a",
      transport: "a",
      accommodation: "a",
      food: "a",
      activities: "a",
      remaining: "a",
    });
  });

  it("returns numbers and ids for the interface to format", () => {
    const { a, b } = result;

    assert.deepEqual(
      [
        a.duration,
        a.headcount,
        a.activityCount,
        a.activitiesPerDay,
        a.paceLabel,
        a.hardest,
        a.travelHours,
      ],
      [4, 3, 5, 1.25, "Relaxed", "Moderate", 13]
    );

    assert.deepEqual(
      [
        b.duration,
        b.headcount,
        b.activityCount,
        b.activitiesPerDay,
        b.paceLabel,
        b.hardest,
        b.travelHours,
      ],
      [3, 4, 5, 1.67, "Balanced", "Easy", 11]
    );

    assert.equal(a.costs.total, 36225);
    assert.equal(b.costs.total, 69300);

    assert.deepEqual(a.destinations, ["Pokhara"]);
    assert.equal(b.departureDate, "2027-05-01");
    assert.equal(a.accommodation, "hotel");
  });
});

// ==========================================================================
// COMPARISON: OTHER CASES
// ==========================================================================

describe("comparison: other cases", () => {
  it("Pokhara getaway and Kathmandu heritage weekend: both within budget", () => {
    const result = compareTrips(catalog, pokhara, kathmandu);

    assert.deepEqual(result.insights, [
      '"Pokhara getaway with friends" costs NPR 525 less in total and NPR 6,300 less per person.',
      '"Pokhara getaway with friends" is 1 day longer.',
    ]);

    assert.equal(result.b.hardest, "Moderate");
  });

  it("a trip compared with itself has nothing to say but the total", () => {
    const result = compareTrips(
      catalog,
      pokhara,
      clone(pokhara)
    );

    assert.deepEqual(result.insights, [
      "Both trips have the same estimated total cost.",
    ]);

    assert.deepEqual(
      Object.values(result.better).filter(Boolean),
      []
    );
  });

  // ------------------------------------------------------------------------
  // DIFFERENT GROUP SIZES
  // ------------------------------------------------------------------------

  it("warns when the smaller trip is only cheaper in total, not per person", () => {
    const solo = clone(pokhara);

    // One adult travelling alone.
    solo.travelers = {
      adults: 1,
      children: 0,
    };

    // Shorten the solo trip to two days.
    solo.days = solo.days.slice(0, 2);

    // Increase its daily costs.
    // The solo trip should remain cheaper overall,
    // but Pokhara should be cheaper per person.
    solo.days = solo.days.map((day) => ({
      ...day,

      transport: day.transport
        ? {
            ...day.transport,
            costPerPerson:
              day.transport.costPerPerson * 2,
          }
        : day.transport,

      accommodation: day.accommodation
        ? {
            ...day.accommodation,
            costPerPerson:
              day.accommodation.costPerPerson * 2,
          }
        : day.accommodation,

      food: day.food
        ? {
            ...day.food,
            costPerPerson:
              day.food.costPerPerson * 2,
          }
        : day.food,

      slots: Object.fromEntries(
        Object.entries(day.slots || {}).map(
          ([slot, activities]) => [
            slot,
            activities.map((activity) => ({
              ...activity,
              costPerPerson:
                (activity.costPerPerson || 0) * 2,
            })),
          ]
        )
      ),
    }));

    // Compare the solo trip first.
    const result = compareTrips(
      catalog,
      solo,
      pokhara
    );

    // Solo trip must be cheaper in total.
    assert.equal(result.better.total, "a");

    // Pokhara must be cheaper per person.
    assert.equal(result.better.perPerson, "b");

    // Verify the warning message.
    assert.match(
      result.insights[0],
      /costs less in total, but .* costs less per person, because the groups are different sizes\./
    );
  });

  // ------------------------------------------------------------------------
  // PACE AND HARDEST ACTIVITY
  // ------------------------------------------------------------------------

  it("works out pace and the hardest activity", () => {
    const packed = clone(pokhara);

    const day = clone(pokhara.days[1]);

    day.slots.evening = [
      pokhara.days[0].slots.evening[0],
    ];

    // Three activities in one day.
    packed.days = [day];

    const metrics = getTripMetrics(
      catalog,
      packed
    );

    assert.equal(metrics.activitiesPerDay, 3);
    assert.equal(metrics.paceLabel, "Packed");

    // Custom activities have no catalog rating.
    const custom = clone(pokhara);

    for (const d of custom.days) {
      for (const slot of [
        "morning",
        "afternoon",
        "evening",
      ]) {
        d.slots[slot] = d.slots[slot].map(
          (item) => ({
            ...item,
            activityId: null,
          })
        );
      }
    }

    assert.equal(
      getTripMetrics(catalog, custom).hardest,
      null
    );
  });
});
