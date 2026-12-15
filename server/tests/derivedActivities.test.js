import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FEE_NOTE, activityFromAttraction, pickActivities } from "../scripts/lib/derivedActivities.js";
import { INTENSITIES, INTERESTS, TIME_SLOTS } from "../src/constants.js";

const attraction = (name, type, extra = {}) => ({ name, type, description: `About ${name}.`, entryFee: null, ...extra });

describe("activities derived from attractions", () => {
  it("makes a valid activity and says when the fee is unknown", () => {
    const activity = activityFromAttraction(attraction("Rani Mahal", "Historical site"));
    assert.equal(activity.name, "Visit Rani Mahal");
    assert.ok(INTERESTS.includes(activity.category));
    assert.ok(INTENSITIES.includes(activity.intensity));
    assert.ok(TIME_SLOTS.includes(activity.bestTime));
    assert.equal(activity.costPerPerson, 0);
    assert.ok(activity.description.includes(FEE_NOTE));
    assert.equal(activity.verificationStatus, "estimated");
  });

  it("uses a known fee and leaves out the note", () => {
    const activity = activityFromAttraction(attraction("Museum", "Museum", { entryFee: 300 }));
    assert.equal(activity.costPerPerson, 300);
    assert.ok(!activity.description.includes(FEE_NOTE));
  });

  it("keeps the text and the name within the model limits", () => {
    const activity = activityFromAttraction(attraction("N".repeat(120), "Nature", { description: "D".repeat(500) }));
    assert.ok(activity.name.length <= 80);
    assert.ok(activity.description.length <= 300);
  });

  it("picks different kinds first, at most four, in a steady order", () => {
    const list = [
      attraction("A Temple", "Religious site"),
      attraction("B Temple", "Religious site"),
      attraction("C Lake", "Nature"),
      attraction("D View", "Viewpoint"),
      attraction("E Fort", "Historical site"),
      attraction("F Temple", "Religious site"),
    ];
    const picked = pickActivities(list);
    assert.equal(picked.length, 4);
    assert.deepEqual(
      picked.map((item) => item.category),
      ["religious", "nature", "photography", "historical"]
    );
    assert.deepEqual(pickActivities([...list].reverse()), picked);
  });

  it("returns nothing when there are no attractions", () => {
    assert.deepEqual(pickActivities([]), []);
  });
});
