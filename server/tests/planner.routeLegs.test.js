import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { legFromOsrm, legsFromPlannerData, sortedPair } from "../scripts/lib/routeLegs.js";
import { RouteLeg } from "../src/models/index.js";
import { createCatalog } from "../src/services/planner/catalog.js";
import { FLIGHT_ROUTES, ROAD_ROUTE_OVERRIDES } from "../src/services/planner/options.js";
import { getRouteLeg, getTripRoute } from "../src/services/planner/route.js";
import { errorPaths } from "./fixtures.js";
import { loadSeedCatalog } from "./support/seedCatalog.js";

const seed = loadSeedCatalog();
const TRANSPORTS = ["tourist-bus", "private-car", "flight"];

const { legs: plannerLegs, problems } = legsFromPlannerData({
  destinations: seed.destinations,
  roadOverrides: ROAD_ROUTE_OVERRIDES,
  flightRoutes: FLIGHT_ROUTES,
});
const withLegs = (extra = []) =>
  createCatalog({ destinations: seed.destinations, activities: seed.activities, routeLegs: [...plannerLegs, ...extra] });

const figures = (leg) => [leg.distanceKm, leg.hours, leg.costPerPerson, leg.segments.map((item) => item.mode).join(",")];

describe("route legs from the planner's own data", () => {
  it("are built without problems: Kathmandu roads, 5 road overrides, 5 flights", () => {
    assert.deepEqual(problems, []);
    const roads = plannerLegs.filter((leg) => leg.mode === "road");
    assert.equal(roads.length, seed.destinations.length - 1 + Object.keys(ROAD_ROUTE_OVERRIDES).length - 0 - overlaps());
    assert.equal(plannerLegs.filter((leg) => leg.mode === "flight").length, 5);
    for (const leg of plannerLegs) {
      assert.ok(leg.from < leg.to, `${leg.from} ${leg.to}`);
      assert.equal(leg.verificationStatus, "estimated");
    }
  });

  it("give exactly the same answer as the built-in tables for every pair and transport", () => {
    const catalog = withLegs();
    const slugs = seed.destinations.map((item) => item.slug);
    let compared = 0;

    for (const from of slugs) {
      for (const to of slugs) {
        for (const transport of TRANSPORTS) {
          assert.deepEqual(
            figures(getRouteLeg(catalog, from, to, transport)),
            figures(getRouteLeg(seed, from, to, transport)),
            `${from} to ${to} by ${transport}`
          );
          compared += 1;
        }
      }
    }
    assert.equal(compared, slugs.length * slugs.length * TRANSPORTS.length);
  });

  it("are valid records for the model", async () => {
    for (const leg of plannerLegs) {
      assert.deepEqual(await errorPaths(new RouteLeg(leg)), [], `${leg.from} ${leg.to} ${leg.mode}`);
    }
  });
});

// Overrides that are also Kathmandu pairs would be counted once; none are today.
function overlaps() {
  return Object.keys(ROAD_ROUTE_OVERRIDES).filter((pair) => pair.split("|").includes("kathmandu")).length;
}

describe("a stored leg wins over the built-in estimate", () => {
  const stored = { from: "chitwan", to: "pokhara", mode: "road", distanceKm: 120, verificationStatus: "estimated", confidence: "medium" };

  it("replaces the through-Kathmandu estimate for a pair with no override", () => {
    const before = getRouteLeg(withLegs(), "pokhara", "chitwan");
    const after = getRouteLeg(withLegs([stored]), "pokhara", "chitwan");

    assert.equal(before.viaHub, false); // chitwan|pokhara is an override already
    assert.equal(after.distanceKm, 120);
    assert.deepEqual(after.basis, ["stored-leg"]);
    assert.equal(after.segments.length, 1);
  });

  it("is used in both directions", () => {
    const catalog = withLegs([stored]);
    assert.equal(getRouteLeg(catalog, "chitwan", "pokhara").distanceKm, 120);
    assert.equal(getRouteLeg(catalog, "pokhara", "chitwan").distanceKm, 120);
  });

  it("makes a pair that had to go through Kathmandu a direct trip", () => {
    const without = getRouteLeg(withLegs(), "nagarkot", "bandipur");
    assert.equal(without.viaHub, true);
    assert.equal(without.segments.length, 2);

    const direct = { from: "bandipur", to: "nagarkot", mode: "road", distanceKm: 140, verificationStatus: "estimated", confidence: "medium" };
    const leg = getRouteLeg(withLegs([direct]), "nagarkot", "bandipur");
    assert.equal(leg.viaHub, false);
    assert.equal(leg.segments.length, 1);
    assert.equal(leg.distanceKm, 140);
    assert.ok(leg.distanceKm < without.distanceKm);
  });

  it("changes the price of a flight", () => {
    const fare = { from: "kathmandu", to: "pokhara", mode: "flight", distanceKm: 0, fare: 9500, hours: 0.5, verificationStatus: "estimated", confidence: "low" };
    const catalog = withLegs([fare]);
    const leg = getRouteLeg(catalog, "kathmandu", "pokhara", "flight");
    assert.equal(leg.costPerPerson, 9500);
    assert.deepEqual(leg.basis, ["stored-leg"]);
  });
});

describe("where a number comes from", () => {
  it("is named on every leg, and nothing is called verified by default", () => {
    const catalog = withLegs();
    const leg = getRouteLeg(catalog, "kathmandu", "pokhara");
    assert.equal(leg.verificationStatus, "estimated");
    assert.deepEqual(leg.basis, ["stored-leg"]);
    assert.deepEqual(getRouteLeg(seed, "kathmandu", "pokhara").basis, ["from-kathmandu"]);
    assert.deepEqual(getRouteLeg(seed, "kathmandu", "everest-region").basis, ["sample-flight"]);
  });

  it("calls a leg verified only when every part is verified", () => {
    const verifiedLeg = (from, to) => ({ from, to, mode: "road", distanceKm: 200, verificationStatus: "verified", confidence: "high" });
    const catalog = withLegs([verifiedLeg("kathmandu", "pokhara")]);
    assert.equal(getRouteLeg(catalog, "kathmandu", "pokhara").verificationStatus, "verified");
    // Pokhara to Chitwan goes direct (override, not verified).
    assert.equal(getRouteLeg(catalog, "pokhara", "chitwan").verificationStatus, "estimated");

    // Kathmandu to Pokhara to Mustang's second half is not verified, so a mixed trip is not verified.
    const route = getTripRoute(catalog, "kathmandu", ["pokhara", "mustang"], "tourist-bus");
    assert.ok(route.legs.some((leg) => leg.verificationStatus === "estimated"));
  });

  it("marks a position outside the list as a straight-line estimate", () => {
    const cost = { budget: { stay: 1, food: 1, localTransport: 1 }, standard: { stay: 1, food: 1, localTransport: 1 }, premium: { stay: 1, food: 1, localTransport: 1 } };
    const small = createCatalog({
      destinations: [
        { slug: "kathmandu", name: "Kathmandu", point: { latitude: 27.7172, longitude: 85.324 }, costPerDay: cost, fromKathmandu: { distanceKm: 0, hours: 0, mode: "" } },
        { slug: "gorkha", name: "Gorkha", point: { latitude: 28.0, longitude: 84.63 }, costPerDay: cost, fromKathmandu: { distanceKm: 140, hours: 5, mode: "Bus" } },
      ],
    });
    const leg = getRouteLeg(small, "geo:27.9000,84.6000", "gorkha");
    assert.ok(leg.basis.includes("straight-line"));
    assert.equal(leg.verificationStatus, "estimated");
  });

  it("marks an empty leg as an estimate with no basis", () => {
    const leg = getRouteLeg(seed, "pokhara", "pokhara");
    assert.deepEqual(leg.basis, []);
    assert.equal(leg.verificationStatus, "estimated");
  });
});

describe("route legs: helpers and the model", () => {
  it("keeps a pair in alphabetical order", () => {
    assert.deepEqual(sortedPair("pokhara", "chitwan"), ["chitwan", "pokhara"]);
    assert.deepEqual(sortedPair("a", "b"), ["a", "b"]);
  });

  it("accepts an OSRM answer, and refuses a straight line", () => {
    const leg = legFromOsrm("pokhara", "chitwan", { source: "osrm", distanceKm: 168.4, durationMinutes: 242.6 });
    assert.deepEqual([leg.from, leg.to, leg.mode, leg.distanceKm, leg.durationMinutes], ["chitwan", "pokhara", "road", 168.4, 243]);
    assert.equal(leg.method, "osrm");
    assert.equal(leg.verificationStatus, "estimated");
    assert.equal(legFromOsrm("a", "b", { source: "straight", distanceKm: 50 }), null);
    assert.equal(legFromOsrm("a", "b", null), null);
    assert.equal(legFromOsrm("a", "b", { source: "osrm", distanceKm: 0 }), null);
  });

  const valid = () => ({ from: "chitwan", to: "pokhara", mode: "road", distanceKm: 170 });

  it("requires alphabetical order and two different places", async () => {
    assert.deepEqual(await errorPaths(new RouteLeg(valid())), []);
    assert.ok((await errorPaths(new RouteLeg({ ...valid(), from: "pokhara", to: "chitwan" }))).includes("from"));
    assert.ok((await errorPaths(new RouteLeg({ ...valid(), to: "chitwan" }))).includes("to"));
  });

  it("needs a fare and hours for a flight", async () => {
    const paths = await errorPaths(new RouteLeg({ ...valid(), mode: "flight" }));
    assert.ok(paths.includes("fare"));
    assert.ok(paths.includes("hours"));
    assert.deepEqual(await errorPaths(new RouteLeg({ ...valid(), mode: "flight", fare: 8000, hours: 0.5 })), []);
  });

  it("cannot be 'verified' without a real source and a date", async () => {
    const paths = await errorPaths(new RouteLeg({ ...valid(), verificationStatus: "verified" }));
    assert.ok(paths.includes("lastVerifiedAt"));
    assert.ok(paths.includes("dataSource.name"));
  });
});
