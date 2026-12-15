import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  formatTravelTime,
  getRouteLeg,
  getStartDestinationId,
  getTripRoute,
  isInNepal,
  nearestPlace,
  orderDestinations,
  parseGeoId,
  toGeoId,
} from "../src/services/planner/route.js";
import { createCatalog } from "../src/services/planner/catalog.js";
import { validateRequirements } from "../src/services/planner/generator.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

const catalog = loadSeedCatalog();
const summary = (leg) => [leg.distanceKm, leg.hours, leg.costPerPerson];

describe("route estimates", () => {
  it("formats travel times", () => {
    assert.equal(formatTravelTime(0.5), "30 min");
    assert.equal(formatTravelTime(0.6), "35 min");
    assert.equal(formatTravelTime(1), "1 hour");
    assert.equal(formatTravelTime(6.5), "6.5 hours");
  });

  it("maps the starting city to a destination, defaulting to Kathmandu", () => {
    assert.equal(getStartDestinationId("Pokhara"), "pokhara");
    assert.equal(getStartDestinationId("  lumbini "), "lumbini");
    assert.equal(getStartDestinationId("Biratnagar"), "kathmandu");
    assert.equal(getStartDestinationId(undefined), "kathmandu");
  });

  it("estimates Kathmandu to Pokhara by bus, car and flight", () => {
    const bus = getRouteLeg(catalog, "kathmandu", "pokhara", "tourist-bus");
    assert.deepEqual(summary(bus), [200, 6.5, 1200]);
    assert.equal(bus.label, "Tourist bus Kathmandu → Pokhara (about 6.5 hours)");

    const car = getRouteLeg(catalog, "kathmandu", "pokhara", "private-car");
    assert.deepEqual(summary(car), [200, 5, 3000]);

    const flight = getRouteLeg(catalog, "kathmandu", "pokhara", "flight");
    assert.deepEqual(summary(flight), [200, 0.5, 8000]);
    assert.equal(flight.label, "Domestic flight Kathmandu → Pokhara (about 30 min)");
  });

  it("estimates Chitwan, and uses the direct Pokhara to Chitwan road", () => {
    assert.deepEqual(summary(getRouteLeg(catalog, "kathmandu", "chitwan")), [170, 5.5, 1000]);

    const direct = getRouteLeg(catalog, "pokhara", "chitwan");
    assert.equal(direct.segments.length, 1);
    assert.deepEqual(summary(direct), [170, 5.5, 1000]);

    // A flight is only used where one exists: Chitwan has none, so it stays a bus.
    const noFlight = getRouteLeg(catalog, "kathmandu", "chitwan", "flight");
    assert.equal(noFlight.segments[0].mode, "tourist-bus");
  });

  it("goes through Kathmandu when places are not directly linked", () => {
    const leg = getRouteLeg(catalog, "pokhara", "everest-region", "tourist-bus");

    assert.equal(leg.segments.length, 2);
    assert.deepEqual(leg.segments.map((item) => item.mode), ["tourist-bus", "flight"]);
    assert.deepEqual(summary(leg), [340, 7.1, 19200]);
    assert.equal(
      leg.label,
      "Tourist bus + Domestic flight Pokhara → Kathmandu → Everest Region (about 7.1 hours)"
    );

    // Everest is always reached by air, whatever transport was chosen.
    assert.equal(getRouteLeg(catalog, "kathmandu", "everest-region", "tourist-bus").segments[0].mode, "flight");
  });

  it("gives an empty leg for the same place or an unknown one", () => {
    for (const leg of [
      getRouteLeg(catalog, "pokhara", "pokhara"),
      getRouteLeg(catalog, "kathmandu", "atlantis"),
    ]) {
      assert.deepEqual(leg.segments, []);
      assert.deepEqual(summary(leg), [0, 0, 0]);
      assert.equal(leg.label, "");
    }
  });

  it("orders destinations as a nearest-neighbour route", () => {
    assert.deepEqual(
      orderDestinations(catalog, "kathmandu", ["pokhara", "bandipur", "nagarkot"], "tourist-bus"),
      ["nagarkot", "bandipur", "pokhara"]
    );
    assert.deepEqual(orderDestinations(catalog, "kathmandu", [], "tourist-bus"), []);
  });

  it("totals a round trip", () => {
    const pokhara = getTripRoute(catalog, "kathmandu", ["pokhara"], "tourist-bus");
    assert.deepEqual(pokhara.legs.map((leg) => leg.kind), ["outbound", "return"]);
    assert.deepEqual(
      [pokhara.totalDistanceKm, pokhara.totalHours, pokhara.totalCostPerPerson],
      [400, 13, 2400]
    );

    const everest = getTripRoute(catalog, "kathmandu", ["everest-region"], "tourist-bus");
    assert.deepEqual(
      [everest.totalDistanceKm, everest.totalHours, everest.totalCostPerPerson],
      [280, 1.2, 36000]
    );

    assert.deepEqual(getTripRoute(catalog, "kathmandu", [], "tourist-bus").legs, []);
  });
});

// ---------- A trip that starts from a position ----------

describe("a start that is a position", () => {
  const cost = { budget: { stay: 1000, food: 500, localTransport: 100 } };
  const catalog = createCatalog({
    destinations: [
      { slug: "kathmandu", name: "Kathmandu", point: { latitude: 27.7172, longitude: 85.324 }, costPerDay: cost, fromKathmandu: { distanceKm: 0, hours: 0, mode: "" } },
      { slug: "pokhara", name: "Pokhara", point: { latitude: 28.2096, longitude: 83.9856 }, costPerDay: cost, fromKathmandu: { distanceKm: 200, hours: 7, mode: "Bus" } },
      { slug: "gorkha", name: "Gorkha", point: { latitude: 28.0, longitude: 84.63 }, costPerDay: cost, fromKathmandu: { distanceKm: 140, hours: 5, mode: "Bus" } },
    ],
  });

  it("reads and writes position ids", () => {
    assert.deepEqual(parseGeoId("geo:27.7172,85.3240"), { latitude: 27.7172, longitude: 85.324 });
    assert.equal(parseGeoId("Pokhara"), null);
    assert.equal(parseGeoId("geo:99.5,85"), null);
    assert.equal(toGeoId({ latitude: 27.71724, longitude: 85.324 }), "geo:27.7172,85.3240");
    assert.equal(isInNepal({ latitude: 27.7, longitude: 85.3 }), true);
    assert.equal(isInNepal({ latitude: 28.6, longitude: 77.2 }), false); // Delhi
  });

  it("finds the nearest listed place", () => {
    const near = nearestPlace(catalog, { latitude: 27.99, longitude: 84.6 });
    assert.equal(near.slug, "gorkha");
  });

  it("accepts a listed destination by name or slug as the start", () => {
    assert.equal(getStartDestinationId("Gorkha", catalog), "gorkha");
    assert.equal(getStartDestinationId("gorkha", catalog), "gorkha");
    assert.equal(getStartDestinationId("geo:27.99,84.6", catalog), "geo:27.9900,84.6000");
  });

  it("adds the road from the position to the nearest place", () => {
    const leg = getRouteLeg(catalog, "geo:27.9000,84.6000", "gorkha", "tourist-bus");
    assert.equal(leg.segments.length, 1);
    assert.ok(leg.distanceKm > 0 && leg.costPerPerson >= 100);
    assert.match(leg.label, /Your location/);

    const onward = getRouteLeg(catalog, "geo:27.9000,84.6000", "pokhara", "tourist-bus");
    assert.ok(onward.segments.length >= 2);
    assert.ok(onward.costPerPerson > leg.costPerPerson);

    const back = getRouteLeg(catalog, "gorkha", "geo:27.9000,84.6000", "tourist-bus");
    assert.equal(back.costPerPerson, leg.costPerPerson);
  });

  it("treats a position within a few km of a listed place as that place", () => {
    const leg = getRouteLeg(catalog, "geo:28.0010,84.6310", "gorkha", "tourist-bus");
    assert.equal(leg.segments.length, 0);
  });

  it("checks the start when validating requirements", () => {
    const base = { destinationIds: ["pokhara"], departureDate: "2027-03-01", returnDate: "2027-03-03", adults: 2, children: 0, budgetTotal: 40000, interests: ["nature"] };
    const run = (startingLocation) => validateRequirements(catalog, { ...base, startingLocation }, { today: "2027-01-01" });

    assert.equal(run("geo:27.9000,84.6000").value.startingLocation, "geo:27.9000,84.6000");
    assert.equal(run("gorkha").value.startingLocation, "Gorkha");
    assert.ok(run("geo:28.6000,77.2000").errors.some((item) => item.field === "startingLocation")); // outside Nepal
    assert.ok(run("Atlantis").errors.some((item) => item.field === "startingLocation"));
  });
});
