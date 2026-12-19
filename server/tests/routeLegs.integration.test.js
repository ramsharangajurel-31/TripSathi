import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, Attraction, Destination, RouteLeg } = await import("../src/models/index.js");
const { legsFromPlannerData } = await import("../scripts/lib/routeLegs.js");
const { loadCatalog } = await import("../src/services/planner/catalogLoader.js");
const { FLIGHT_ROUTES, ROAD_ROUTE_OVERRIDES } = await import("../src/services/planner/options.js");
const { getRouteLeg } = await import("../src/services/planner/route.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");

describe("route legs against a real database", () => {
  let before_;

  before(async () => {
    await connectTestDatabase();
    await clearCollections(RouteLeg);
    await seedTestCatalog();
    before_ = getRouteLeg(await loadCatalog(), "nagarkot", "bandipur");
  });

  after(async () => {
    await clearCollections(RouteLeg, Activity, Attraction, Destination);
    await disconnectDatabase();
  });

  it("stores the planner's own data and gives the same numbers afterwards", async () => {
    const destinations = await Destination.find({}, "slug fromKathmandu").lean();
    const { legs, problems } = legsFromPlannerData({
      destinations,
      roadOverrides: ROAD_ROUTE_OVERRIDES,
      flightRoutes: FLIGHT_ROUTES,
    });
    assert.deepEqual(problems, []);
    await RouteLeg.create(legs);

    const catalog = await loadCatalog();
    assert.equal(catalog.routeLegs.length, legs.length);

    const plain = getRouteLeg(catalog, "kathmandu", "pokhara", "tourist-bus");
    assert.equal(plain.distanceKm, 200);
    assert.deepEqual(plain.basis, ["stored-leg"]);
    assert.equal(getRouteLeg(catalog, "nagarkot", "bandipur").distanceKm, before_.distanceKm);
  });

  it("refuses the same pair and mode twice", async () => {
    await assert.rejects(RouteLeg.create({ from: "kathmandu", to: "pokhara", mode: "road", distanceKm: 210 }), /duplicate|E11000/i);
  });

  it("uses a new direct leg at once, and ignores a hidden one", async () => {
    await RouteLeg.create({ from: "bandipur", to: "nagarkot", mode: "road", distanceKm: 140, confidence: "medium", method: "manual" });
    let catalog = await loadCatalog();
    const direct = getRouteLeg(catalog, "nagarkot", "bandipur");
    assert.equal(direct.viaHub, false);
    assert.equal(direct.distanceKm, 140);

    await RouteLeg.updateOne({ from: "bandipur", to: "nagarkot", mode: "road" }, { status: "inactive" });
    catalog = await loadCatalog();
    assert.equal(getRouteLeg(catalog, "nagarkot", "bandipur").viaHub, true);
  });
});
