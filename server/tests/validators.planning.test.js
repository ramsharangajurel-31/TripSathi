import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  compareBody,
  previewTripBody,
  regenerateBody,
  restoreBody,
  scenarioBody,
  versionParams,
} from "../src/validators/trips.js";

describe("planning input", () => {
  it("a what-if scenario carries only the values to change, and may be empty", () => {
    assert.equal(scenarioBody.safeParse({}).success, true);

    const good = scenarioBody.safeParse({
      budgetTotal: 30000, days: 5, adults: 2, children: 1,
      accommodation: "homestay", transport: "private-car", intensity: "easy", pace: "relaxed",
      excluded: ["pokhara:phewa-lake-boating", "64b7f0c2a1b2c3d4e5f60718", "i-ab12cd34ef56"],
    });
    assert.equal(good.success, true);
  });

  it("rejects text for numbers, unknown options, unknown fields and bad activity ids", () => {
    for (const bad of [
      { days: "5" }, { budgetTotal: "30000" }, { adults: 2.5 }, { accommodation: "castle" },
      { transport: "teleport" }, { intensity: "extreme" }, { pace: "turbo" },
      { title: "x" }, { user: "x" }, { saved: true },
      { excluded: "pokhara" }, { excluded: ["bad id!"] }, { excluded: [5] }, { excluded: Array(201).fill("a") },
    ]) {
      assert.equal(scenarioBody.safeParse(bad).success, false, JSON.stringify(bad));
    }
  });

  it("previewing takes the same requirements as creating a trip", () => {
    assert.equal(previewTripBody.safeParse({ destinationIds: ["pokhara"] }).success, true);
    assert.equal(previewTripBody.safeParse({ saved: true }).success, false);
  });

  it("compare needs two trip ids and nothing else", () => {
    assert.equal(compareBody.safeParse({ a: "x".repeat(24), b: "y".repeat(24) }).success, true);
    for (const bad of [{}, { a: "x" }, { a: "", b: "y" }, { a: 1, b: 2 }, { a: "x", b: "y", c: "z" }]) {
      assert.equal(compareBody.safeParse(bad).success, false, JSON.stringify(bad));
    }
  });

  it("regenerate and restore need the version they are based on", () => {
    assert.equal(regenerateBody.safeParse({ baseVersion: 1 }).success, true);
    assert.equal(regenerateBody.safeParse({ baseVersion: 2, fitBudget: false }).success, true);
    for (const bad of [{}, { baseVersion: 0 }, { baseVersion: 1.5 }, { baseVersion: "1" }, { baseVersion: 1, fitBudget: "no" }, { baseVersion: 1, days: [] }]) {
      assert.equal(regenerateBody.safeParse(bad).success, false, JSON.stringify(bad));
    }

    assert.equal(restoreBody.safeParse({ baseVersion: 3 }).success, true);
    assert.equal(restoreBody.safeParse({}).success, false);
    assert.equal(restoreBody.safeParse({ baseVersion: 3, title: "x" }).success, false);
  });

  it("a version in the address must be a positive whole number", () => {
    const parsed = versionParams.safeParse({ id: "abc", version: "12" });
    assert.equal(parsed.success, true);
    assert.equal(parsed.data.version, 12);

    for (const version of ["0", "-1", "1.5", "abc", "", "1e3"]) {
      assert.equal(versionParams.safeParse({ id: "abc", version }).success, false, version);
    }
  });
});