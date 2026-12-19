import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ALTITUDE_LIMIT_M, rankDestinations } from "../src/services/recommendationRules.js";
import { preferencesRule } from "../src/services/ai/chat.js";
import { updateProfileBody } from "../src/validators/users.js";
import { User } from "../src/models/index.js";
import { errorPaths, validUser } from "./fixtures.js";

const day = (stay, food, move) => ({ stay, food, localTransport: move });
const place = (slug, interests, { altitudeM = 1000, rating = 4, base = 1000 } = {}) => ({
  slug,
  interests,
  altitudeM,
  rating,
  costPerDay: { budget: day(base, base, base), standard: day(base * 2, base * 2, base * 2), premium: day(base * 4, base * 4, base * 4) },
});

const places = [
  place("pokhara", ["nature", "relaxation"], { rating: 4.8, base: 1500 }),
  place("everest-region", ["trekking", "adventure"], { altitudeM: 5000, rating: 4.9, base: 3000 }),
  place("lumbini", ["religious", "culture"], { rating: 4.5, base: 800 }),
  place("chitwan", ["wildlife", "nature"], { rating: 4.6, base: 1200 }),
];
const slugs = (result) => result.items.map((item) => item.slug);

describe("destination suggestions", () => {
  it("without any saved information it ranks by rating and says it is not personalised", () => {
    const result = rankDestinations({ destinations: places });
    assert.equal(result.personalized, false);
    assert.deepEqual(slugs(result), ["everest-region", "pokhara", "chitwan", "lumbini"]);
    assert.ok(result.items.every((item) => item.reasons.length === 0));
  });

  it("puts places matching the saved interests first and explains why", () => {
    const result = rankDestinations({ destinations: places, profile: { interests: ["wildlife", "nature"] } });
    assert.equal(result.personalized, true);
    assert.equal(result.items[0].slug, "chitwan");
    assert.deepEqual(result.items[0].reasons[0], { type: "interest", interests: ["wildlife", "nature"] });
    assert.equal(result.items[1].slug, "pokhara");
  });

  it("counts the interests of earlier trips less than the profile, and not twice", () => {
    const result = rankDestinations({
      destinations: places,
      profile: { interests: ["culture"] },
      history: { interests: ["culture", "wildlife"] },
    });
    const lumbini = result.items.find((item) => item.slug === "lumbini");
    const chitwan = result.items.find((item) => item.slug === "chitwan");
    assert.deepEqual(lumbini.reasons, [{ type: "interest", interests: ["culture"] }]);
    assert.deepEqual(chitwan.reasons, [{ type: "trip-interest", interests: ["wildlife"] }]);
  });

  it("keeps high places away from an easy traveller", () => {
    const result = rankDestinations({ destinations: places, profile: { intensity: "easy" } });
    assert.equal(slugs(result).at(-1), "everest-region");
    const everest = result.items.find((item) => item.slug === "everest-region");
    assert.ok(!everest.reasons.some((reason) => reason.type === "intensity"));
    assert.ok(result.items.find((item) => item.slug === "pokhara").reasons.some((reason) => reason.type === "intensity"));
    assert.equal(ALTITUDE_LIMIT_M.challenging, Infinity);
  });

  it("rewards places at or under the middle daily cost for the saved budget level", () => {
    const result = rankDestinations({ destinations: places, profile: { budgetCategory: "budget" } });
    const cheap = result.items.find((item) => item.slug === "lumbini");
    const dear = result.items.find((item) => item.slug === "everest-region");
    assert.ok(cheap.reasons.some((reason) => reason.type === "budget"));
    assert.ok(!dear.reasons.some((reason) => reason.type === "budget"));
  });

  it("leaves out planned and hidden places, and honours the limit", () => {
    const result = rankDestinations({
      destinations: places,
      history: { plannedSlugs: ["pokhara"] },
      hidden: ["lumbini"],
      limit: 1,
    });
    assert.equal(result.items.length, 1);
    assert.ok(!["pokhara", "lumbini"].includes(result.items[0].slug));
    const all = rankDestinations({ destinations: places, history: { plannedSlugs: ["pokhara"] }, hidden: ["lumbini"] });
    assert.deepEqual(slugs(all).sort(), ["chitwan", "everest-region"]);
  });

  it("adds a point for favourites and gives the same answer every time", () => {
    const input = { destinations: places, profile: { interests: ["nature"] }, favourites: ["chitwan"] };
    const first = rankDestinations(input);
    assert.ok(first.items.find((item) => item.slug === "chitwan").reasons.some((reason) => reason.type === "favorite"));
    assert.deepEqual(rankDestinations(input), first);
  });
});

describe("assistant personalization", () => {
  it("writes one line from fixed choices only", () => {
    const line = preferencesRule({ interests: ["food", "nature"], budgetCategory: "budget", pace: "relaxed" });
    assert.match(line, /interests: food, nature/);
    assert.match(line, /budget level: budget/);
    assert.match(line, /pace: relaxed/);
    assert.match(line, /never change a cost/);
  });

  it("writes nothing when there are no preferences", () => {
    assert.equal(preferencesRule(null), null);
    assert.equal(preferencesRule({}), null);
    assert.equal(preferencesRule({ interests: [] }), null);
  });
});

describe("account fields for personalization", () => {
  it("lets the user switch the assistant setting, and only with true or false", () => {
    assert.equal(updateProfileBody.safeParse({ aiPersonalization: false }).success, true);
    assert.equal(updateProfileBody.safeParse({ aiPersonalization: "no" }).success, false);
  });

  it("does not let the profile form write the hidden list", () => {
    assert.equal(updateProfileBody.safeParse({ hiddenDestinations: ["pokhara"] }).success, false);
  });

  it("defaults the setting to on and keeps the hidden list off normal reads", async () => {
    const user = new User(validUser());
    assert.equal(user.aiPersonalization, true);
    assert.deepEqual(await errorPaths(user), []);
    assert.equal(User.schema.path("hiddenDestinations").options.select, false);
  });
});
