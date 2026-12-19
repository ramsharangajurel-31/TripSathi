import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { Activity } from "../src/models/index.js";
import { buildActivityFilter } from "../src/services/catalog.service.js";
import { MIN_SAVING_KG, buildTips } from "../src/services/sustainability.service.js";
import { activityListQuery } from "../src/validators/catalog.js";
import { createActivityBody } from "../src/validators/admin.js";
import { errorPaths, validActivity } from "./fixtures.js";
import { readFileSync } from "node:fs";

describe("local experiences", () => {
  it("is off unless an activity is tagged", async () => {
    const activity = new Activity({ ...validActivity(), destination: "0".repeat(24) });
    assert.equal(activity.localExperience, false);
    assert.deepEqual(await errorPaths(activity), []);
  });

  it("can be asked for in the activity list", () => {
    assert.equal(activityListQuery.parse({ local: "true" }).local, true);
    assert.equal(buildActivityFilter({ local: true }, []).localExperience, true);
    assert.ok(!("localExperience" in buildActivityFilter({}, [])));
  });

  it("lets an admin set the tag, and only true or false", () => {
    const body = { destination: "pokhara", name: "Village tea", category: "food", durationHours: 1, costPerPerson: 100 };
    assert.equal(createActivityBody.safeParse({ ...body, localExperience: true }).success, true);
    assert.equal(createActivityBody.safeParse({ ...body, localExperience: "yes" }).success, false);
  });

  it("tags some seed activities, not all, and none that are unknown", () => {
    const activities = JSON.parse(readFileSync(new URL("../data/seed/activities.json", import.meta.url), "utf8"));
    const tagged = activities.filter((item) => item.localExperience === true);
    assert.ok(tagged.length >= 5 && tagged.length < activities.length);
    assert.ok(activities.every((item) => item.localExperience === undefined || item.localExperience === true));
  });
});

describe("sustainability tips", () => {
  const options = [
    { mode: "tourist-bus", kgCO2e: 10 },
    { mode: "private-car", kgCO2e: 40 },
    { mode: "flight", kgCO2e: 120 },
  ];

  it("suggests the cleaner ways, biggest saving first, with the saving worked out by the server", () => {
    const tips = buildTips("flight", options);
    assert.deepEqual(tips.map((tip) => tip.mode), ["tourist-bus", "private-car"]);
    assert.equal(tips[0].savesKg, 110);
    assert.equal(tips[0].percent, 92);
  });

  it("has nothing to say when the current way is already the lowest", () => {
    assert.deepEqual(buildTips("tourist-bus", options), []);
  });

  it("ignores tiny or unknown differences", () => {
    assert.deepEqual(buildTips("private-car", [{ mode: "private-car", kgCO2e: 10 }, { mode: "tourist-bus", kgCO2e: 10 - MIN_SAVING_KG / 2 }]), []);
    assert.deepEqual(buildTips("train", options), []);
    assert.deepEqual(buildTips("flight", [{ mode: "flight", kgCO2e: 0 }]), []);
  });
});
