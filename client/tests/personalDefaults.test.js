import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { applySavedPreferences } from "../src/utils/personalDefaults.js";

const blank = () => ({
  interests: [],
  budgetCategory: "standard",
  preferences: { accommodation: "hotel", transport: "tourist-bus", intensity: "moderate", pace: "balanced", special: "" },
});

describe("starting a trip from saved preferences", () => {
  it("fills a fresh form from valid saved choices", () => {
    const values = applySavedPreferences(blank(), {
      interests: ["nature", "food"],
      budgetCategory: "budget",
      accommodation: "homestay",
      transport: "private-car",
      intensity: "easy",
      pace: "relaxed",
    });
    assert.deepEqual(values.interests, ["nature", "food"]);
    assert.equal(values.budgetCategory, "budget");
    assert.equal(values.preferences.accommodation, "homestay");
    assert.equal(values.preferences.transport, "private-car");
    assert.equal(values.preferences.intensity, "easy");
    assert.equal(values.preferences.pace, "relaxed");
  });

  it("ignores unknown values and keeps the defaults", () => {
    const values = applySavedPreferences(blank(), { interests: ["skydiving", "nature", "nature"], budgetCategory: "luxury", accommodation: "castle", pace: 5 });
    assert.deepEqual(values.interests, ["nature"]);
    assert.equal(values.budgetCategory, "standard");
    assert.equal(values.preferences.accommodation, "hotel");
    assert.equal(values.preferences.pace, "balanced");
  });

  it("never changes the input, and does nothing without saved preferences", () => {
    const original = blank();
    const copy = JSON.parse(JSON.stringify(original));
    applySavedPreferences(original, { accommodation: "resort", interests: ["food"] });
    assert.deepEqual(original, copy);
    assert.equal(applySavedPreferences(original, null), original);
  });

  it("keeps interests the traveller already chose", () => {
    const values = { ...blank(), interests: ["culture"] };
    assert.deepEqual(applySavedPreferences(values, { interests: ["food"] }).interests, ["culture"]);
  });
});
