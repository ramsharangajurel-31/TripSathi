import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createCatalog } from "../src/services/planner/catalog.js";
import { getAlternatives } from "../src/services/planner/alternatives.js";
import { buildSampleTrips } from "./support/sampleTrips.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

const catalog = loadSeedCatalog();
const { pokhara, chitwan } = buildSampleTrips(catalog);
const titles = (list) => list.map((item) => item.title);
const clone = (value) => JSON.parse(JSON.stringify(value));

describe("alternatives: the Pokhara sample trip", () => {
  const result = getAlternatives(catalog, pokhara);

  it("has nothing to swap or add: every suitable activity is already planned", () => {
    assert.deepEqual(result.activities.swaps, []);
    assert.deepEqual(result.activities.explore, []); // paragliding is above Moderate intensity
  });

  it("suggests similar destinations, with the reason", () => {
    assert.deepEqual(titles(result.destinations), ["Chitwan", "Nagarkot", "Bandipur"]);

    const [chitwan, nagarkot, bandipur] = result.destinations;
    assert.equal(chitwan.destinationId, "chitwan");
    assert.equal(chitwan.reason, "About 1 hour less travel from your starting city, about NPR 400 more per person per day.");
    assert.deepEqual(chitwan.interests, ["Nature", "Adventure", "Photography"]);
    assert.equal(nagarkot.reason, "About 5.5 hours less travel from your starting city, about NPR 300 more per person per day.");
    assert.equal(bandipur.reason, "About 1.5 hours less travel from your starting city, about NPR 50 less per person per day.");
  });

  it("suggests cheaper stays, with the saving for the whole group", () => {
    assert.deepEqual(
      result.accommodation.map((item) => [item.title, item.savingTotal, item.reason]),
      [
        ["Homestay", 2700, "Saves about NPR 2,700 over 3 nights for your group."],
        ["Guesthouse", 1350, "Saves about NPR 1,350 over 3 nights for your group."],
      ]
    );
  });
});

describe("alternatives: the Chitwan sample trip", () => {
  const result = getAlternatives(catalog, chitwan);

  it("suggests destinations that are cheaper per day", () => {
    assert.deepEqual(titles(result.destinations), ["Bandipur", "Ghandruk", "Nagarkot"]);
    assert.equal(result.destinations[0].reason, "About NPR 1,300 less per person per day.");
    assert.equal(result.destinations[1].reason, "About NPR 2,300 less per person per day.");
    assert.equal(result.destinations[2].reason, "About 4.5 hours less travel from your starting city, about NPR 800 less per person per day.");
  });

  it("works out stay savings with children counted at half", () => {
    assert.deepEqual(
      result.accommodation.map((item) => [item.title, item.savingTotal]),
      [["Homestay", 6300], ["Guesthouse", 3150]]
    );
    assert.equal(result.accommodation[0].reason, "Saves about NPR 6,300 over 2 nights for your group.");
  });
});

describe("alternatives: swaps and more to explore", () => {
  it("offers a free swap for paid activities, and unused activities that match the interests", () => {
    const sparse = clone(pokhara);
    const drop = new Set(["Phewa Lake boating", "Sarangkot sunrise", "Lakeside evening walk"]);
    for (const day of sparse.days) {
      for (const slot of ["morning", "afternoon", "evening"]) {
        day.slots[slot] = day.slots[slot].filter((item) => !drop.has(item.name));
      }
    }

    const result = getAlternatives(catalog, sparse);

    assert.deepEqual(
      result.activities.swaps.map((item) => [item.replaces, item.title, item.savingTotal]),
      [
        ["World Peace Pagoda hike", "Lakeside evening walk", 900],
        ["Davis Falls and Gupteshwor Cave", "Lakeside evening walk", 900],
      ]
    );
    assert.equal(
      result.activities.swaps[0].reason,
      "Free instead of NPR 300 per person. Saves about NPR 900 for your group."
    );

    assert.deepEqual(titles(result.activities.explore), ["Sarangkot sunrise", "Phewa Lake boating"]);
    assert.equal(
      result.activities.explore[0].reason,
      "Matches your interest in photography in Pokhara. About NPR 700 per person."
    );
    assert.equal(result.activities.explore[1].reason, "Matches your interest in nature in Pokhara. About NPR 800 per person.");
  });

  it("only suggests activities that are in season on the trip's dates", () => {
    const tiers = {
      budget: { stay: 1000, food: 500, localTransport: 100 },
      standard: { stay: 1500, food: 700, localTransport: 150 },
      premium: { stay: 3000, food: 1200, localTransport: 300 },
    };
    const activity = (id, name, cost, seasonalAvailability) => ({
      id, destination: "kathmandu", name, category: "nature", durationHours: 2,
      costPerPerson: cost, intensity: "easy", bestTime: "morning", seasonalAvailability,
    });
    const mini = createCatalog({
      destinations: [
        {
          slug: "kathmandu", name: "Kathmandu", altitudeM: 1400, recommendedDays: 2, interests: ["nature"],
          costPerDay: tiers, fromKathmandu: { distanceKm: 0, hours: 0, mode: "Starting point" },
        },
      ],
      activities: [
        activity("paid-walk", "Paid walk", 500, []),
        activity("monsoon-walk", "Monsoon walk", 0, [6, 7, 8]),
        activity("year-round-walk", "Year-round walk", 0, []),
      ],
    });

    const tripOn = (date) => ({
      destinationIds: ["kathmandu"],
      startingLocation: "Kathmandu",
      departureDate: date,
      returnDate: date,
      travelers: { adults: 1, children: 0 },
      budget: { total: 100000, category: "budget" },
      interests: ["nature"],
      preferences: { intensity: "easy", transport: "tourist-bus" },
      days: [
        {
          id: "d1", dayNumber: 1, destinationId: "kathmandu", accommodation: null,
          slots: {
            morning: [{ id: "d1-morning-0", activityId: "paid-walk", name: "Paid walk", costPerPerson: 500 }],
            afternoon: [], evening: [],
          },
        },
      ],
    });

    assert.deepEqual(titles(getAlternatives(mini, tripOn("2027-03-10")).activities.swaps), ["Year-round walk"]);
    assert.deepEqual(titles(getAlternatives(mini, tripOn("2027-07-10")).activities.swaps), ["Monsoon walk"]);
    assert.deepEqual(titles(getAlternatives(mini, tripOn("2027-03-10")).activities.explore), ["Year-round walk"]);
  });
});