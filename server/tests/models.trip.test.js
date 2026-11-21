import assert from "node:assert/strict";
import { describe, it } from "node:test";

import mongoose from "mongoose";

import { Trip, TripVersion } from "../src/models/index.js";
import { getDayActivities, getTripCosts } from "../src/services/planner/costs.js";
import { generateTrip } from "../src/services/planner/generator.js";
import { planToTripData } from "../src/services/tripMapper.js";
import { errorPaths, findIndex } from "./fixtures.js";
import { TODAY, validInput } from "./support/plannerInput.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

const catalog = loadSeedCatalog();
const plan = generateTrip(catalog, validInput(), { today: TODAY }); // 4 days in Pokhara, NPR 36,225
const owner = new mongoose.Types.ObjectId();

// A fresh copy each time, so one test's changes never leak into another.
const tripData = () => JSON.parse(JSON.stringify(planToTripData(String(owner), plan)));
const make = (changes = {}) => new Trip({ ...tripData(), ...changes });
const paths = (data) => errorPaths(new Trip(data));
const hasPath = (list, prefix) => list.some((path) => path === prefix || path.startsWith(`${prefix}.`));

describe("Trip model: storing a generated plan", () => {
  it("accepts a generated plan and keeps its verified cost (NPR 36,225)", async () => {
    const trip = make();
    assert.deepEqual(await errorPaths(trip), []);

    const costs = getTripCosts(trip.toObject());
    assert.equal(costs.total, 36225);
    assert.equal(costs.remaining, 8775);
    assert.equal(trip.days.length, 4);
    assert.equal(trip.toObject().days.reduce((sum, day) => sum + getDayActivities(day).length, 0), 5);
  });

  it("returns clean JSON with the names the frontend uses", async () => {
    const trip = make({ warnings: [{ code: "REMOTE_PERMITS", message: "Permits are not included." }] });
    await errorPaths(trip);
    const json = trip.toJSON();

    assert.equal(typeof json.id, "string");
    assert.equal(json.userId, String(owner));
    assert.deepEqual(json.generationNotes, ["Permits are not included."]);
    for (const key of ["user", "_id", "__v"]) assert.equal(key in json, false, key);
    assert.equal(json.title, "4-day Pokhara trip");
    assert.equal(json.days[0].slots.afternoon[0].name, "World Peace Pagoda hike");
  });

  it("applies the defaults: not saved, version 1, made by the planner", () => {
    const trip = make();

    assert.equal(trip.saved, false);
    assert.equal(trip.version, 1);
    assert.equal(trip.origin, "planner");
    assert.equal(trip.editedAt, undefined);
    assert.equal(trip.generationMetadata.generator, "rule-based");
  });

  it("copies only the plan's own fields", () => {
    const data = planToTripData("owner-id", { ...plan, generationNotes: ["x"], somethingElse: 1 }, { origin: "what-if" });

    assert.equal(data.user, "owner-id");
    assert.equal(data.origin, "what-if");
    assert.equal("generationNotes" in data, false);
    assert.equal("somethingElse" in data, false);
    assert.equal(data.days, plan.days);
    assert.deepEqual(planToTripData("u", { ...plan, warnings: undefined }).warnings, []);
  });
});

describe("Trip model: rules", () => {
  it("reports every missing required field", async () => {
    const missing = await errorPaths(new Trip({}));

    for (const name of [
      "user", "title", "destinationIds", "startingLocation", "departureDate", "returnDate",
      "travelers", "budget", "interests",
    ]) {
      assert.ok(hasPath(missing, name), `${name} should be required`);
    }
  });

  it("checks the dates", async () => {
    assert.ok(hasPath(await paths({ ...tripData(), departureDate: "2027-02-31" }), "departureDate"));
    assert.ok(hasPath(await paths({ ...tripData(), departureDate: "10/03/2027" }), "departureDate"));
    assert.ok(hasPath(await paths({ ...tripData(), returnDate: "2027-03-09" }), "returnDate"));
    assert.ok(hasPath(await paths({ ...tripData(), returnDate: "2027-04-09" }), "returnDate")); // 31 days
  });

  it("the itinerary must match the dates, the destinations and the day order", async () => {
    const short = tripData();
    short.days.pop();
    assert.ok((await paths(short)).includes("days")); // 3 days for 4 dates

    const longer = { ...tripData(), returnDate: "2027-03-14" };
    assert.ok((await paths(longer)).includes("days")); // 4 days for 5 dates

    const swapped = tripData();
    [swapped.days[0].dayNumber, swapped.days[1].dayNumber] = [2, 1];
    const swappedPaths = await paths(swapped);
    assert.ok(swappedPaths.includes("days.0.dayNumber"));
    assert.ok(swappedPaths.includes("days.1.dayNumber"));

    const elsewhere = tripData();
    elsewhere.days[0].destinationId = "chitwan";
    assert.ok((await paths(elsewhere)).includes("days.0.destinationId"));
  });

  it("day and activity ids must be unique within a trip", async () => {
    const sameActivity = tripData();
    sameActivity.days[2].slots.morning[0].id = sameActivity.days[1].slots.morning[0].id;
    assert.ok((await paths(sameActivity)).includes("days.2.slots.morning.0.id"));

    const sameDay = tripData();
    sameDay.days[1].id = sameDay.days[0].id;
    assert.ok((await paths(sameDay)).includes("days.1.id"));
  });

  it("limits costs, activity details and activities per time of day", async () => {
    const data = tripData();
    data.days[0].transport.costPerPerson = -1;
    data.days[1].food.costPerPerson = 10.5;
    data.days[0].slots.afternoon[0].category = "sports";
    data.days[0].slots.afternoon[0].name = "x";
    const found = await paths(data);

    for (const path of [
      "days.0.transport.costPerPerson",
      "days.1.food.costPerPerson",
      "days.0.slots.afternoon.0.category",
      "days.0.slots.afternoon.0.name",
    ]) {
      assert.ok(found.includes(path), path);
    }

    const crowded = tripData();
    const item = crowded.days[1].slots.morning[0];
    crowded.days[1].slots.morning = Array.from({ length: 7 }, (_, index) => ({ ...item, id: `extra-${index}` }));
    assert.ok(hasPath(await paths(crowded), "days.1.slots.morning"));
  });

  it("checks destinations, travelers, budget and interests", async () => {
    for (const destinationIds of [[], ["pokhara", "pokhara"], ["a", "b", "c", "d", "e"], ["Not A Slug"]]) {
      assert.ok(hasPath(await paths({ ...tripData(), destinationIds }), "destinationIds"), JSON.stringify(destinationIds));
    }

    assert.ok((await paths({ ...tripData(), travelers: { adults: 0, children: 11 } })).includes("travelers.adults"));
    assert.ok((await paths({ ...tripData(), travelers: { adults: 2, children: 11 } })).includes("travelers.children"));
    assert.ok((await paths({ ...tripData(), budget: { total: 100, category: "luxury" } })).includes("budget.total"));
    assert.ok((await paths({ ...tripData(), budget: { total: 45000, category: "luxury" } })).includes("budget.category"));

    for (const interests of [[], ["skydiving"], ["nature", "nature"]]) {
      assert.ok(hasPath(await paths({ ...tripData(), interests }), "interests"), JSON.stringify(interests));
    }
    assert.ok((await paths({ ...tripData(), startingLocation: "Biratnagar" })).includes("startingLocation"));
  });

  it("the owner cannot be changed after creation", () => {
    assert.equal(Trip.schema.path("user").options.immutable, true);
  });

  it("is indexed by owner first", () => {
    assert.ok(findIndex(Trip, (fields) => fields.user === 1 && fields.createdAt === -1));
    assert.ok(findIndex(Trip, (fields) => fields.user === 1 && fields.saved === 1 && fields.createdAt === -1));
    assert.ok(findIndex(Trip, (fields) => fields.user === 1 && fields.departureDate === 1));
  });
});

describe("TripVersion model", () => {
  const snapshot = () => {
    const { title, departureDate, returnDate, travelers, budget, notes, days } = tripData();
    return { title, departureDate, returnDate, travelers, budget, notes, days };
  };
  const version = (changes = {}) =>
    new TripVersion({
      trip: new mongoose.Types.ObjectId(),
      user: owner,
      version: 1,
      reason: "created",
      snapshot: snapshot(),
      ...changes,
    });

  it("accepts a snapshot and refuses bad values", async () => {
    assert.deepEqual(await errorPaths(version()), []);

    for (const changes of [{ reason: "magic" }, { version: 0 }, { version: 1.5 }, { snapshot: undefined }]) {
      const found = await errorPaths(version(changes));
      assert.ok(found.length > 0, JSON.stringify(changes));
    }
  });

  it("allows one snapshot per version of a trip", () => {
    const index = findIndex(TripVersion, (fields) => fields.trip === 1 && fields.version === -1);
    assert.equal(index?.options.unique, true);
  });
});