import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, Attraction, Destination, ProtectedArea, RefreshToken, Trip, TripVersion, User } = await import(
  "../src/models/index.js"
);
const { buildProtectedAreas } = await import("../scripts/lib/protectedAreas.js");
const { loadCatalog } = await import("../src/services/planner/catalogLoader.js");
const { addDays, todayISO } = await import("../src/services/planner/dates.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

const ORIGIN = env.clientOrigins[0];
const HIGH = { limit: 100000 };
const read = (name) => fs.readFileSync(new URL(`../data/seed/${name}`, import.meta.url), "utf8");

const departure = () => addDays(todayISO(), 60);
const requirements = (overrides = {}) => ({
  startingLocation: "Kathmandu",
  destinationIds: ["chitwan"],
  departureDate: departure(),
  returnDate: addDays(departure(), 3),
  adults: 3,
  children: 1,
  budgetTotal: 120000,
  budgetCategory: "standard",
  interests: ["nature", "wildlife"],
  preferences: { accommodation: "hotel", transport: "tourist-bus", intensity: "moderate", pace: "balanced" },
  ...overrides,
});

describe("park fees against a real database", () => {
  let server;
  let base;

  async function signUp() {
    const client = new TestClient(base, ORIGIN);
    const res = await client.post("/api/auth/register", {
      fullName: "Park Visitor",
      email: `parks${Date.now()}${Math.floor(Math.random() * 1000)}@example.com`,
      phone: "9841234567",
      password: "Test@12345",
    });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return client;
  }

  before(async () => {
    await connectTestDatabase();
    await clearCollections(User, RefreshToken, Trip, TripVersion, ProtectedArea);
    await seedTestCatalog();

    const links = JSON.parse(read("protected-area-links.json")).links;
    const { records } = buildProtectedAreas(read("protected-area-fees.csv"), links);
    await ProtectedArea.create(records);
    await ProtectedArea.create({ ...records[0], name: "Hidden Park", slug: "hidden-park", status: "inactive", destinations: ["pokhara"] });

    server = await listen(
      createApp({ rateLimit: HIGH, authLimits: { register: HIGH, login: HIGH, refresh: HIGH, planning: HIGH, tripCreate: HIGH } })
    );
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    server?.close();
    await clearCollections(User, RefreshToken, Trip, TripVersion, ProtectedArea, Activity, Attraction, Destination);
    await disconnectDatabase();
  });

  it("loads active areas into the planner catalog and leaves hidden ones out", async () => {
    const catalog = await loadCatalog();
    assert.equal(catalog.protectedAreas.length, 20);
    assert.ok(!catalog.protectedAreas.some((area) => area.slug === "hidden-park"));
    const chitwan = catalog.protectedAreas.find((area) => area.slug === "chitwan-national-park");
    assert.deepEqual(chitwan.fees, { nepali: 150, saarc: 1000, foreigner: 2000 });
    assert.equal(chitwan.verificationStatus, "estimated");
  });

  it("previews a trip with the fee for the chosen nationality (children free)", async () => {
    const visitor = new TestClient(base, ORIGIN);
    const nepali = await visitor.post("/api/plan/preview", requirements());
    assert.equal(nepali.status, 200, JSON.stringify(nepali.json));
    assert.equal(nepali.json.data.costs.parkFees, 450);
    assert.equal(nepali.json.data.parkFeeLines[0].payers, 3);

    const foreign = await visitor.post(
      "/api/plan/preview",
      requirements({ preferences: { ...requirements().preferences, nationality: "foreigner" } })
    );
    assert.equal(foreign.json.data.costs.parkFees, 6000);
  });

  it("does not charge a trip that visits no protected area, even if a hidden area is linked to it", async () => {
    const visitor = new TestClient(base, ORIGIN);
    const res = await visitor.post("/api/plan/preview", requirements({ destinationIds: ["pokhara"] }));
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.data.costs.parkFees, 0);
  });

  it("rejects an unknown nationality with a clear message", async () => {
    const visitor = new TestClient(base, ORIGIN);
    const res = await visitor.post(
      "/api/plan/preview",
      requirements({ preferences: { ...requirements().preferences, nationality: "martian" } })
    );
    assert.equal(res.status, 400, JSON.stringify(res.json));
  });

  it("saves the fee snapshot with the trip and keeps it when the trip is re-planned", async () => {
    const client = await signUp();
    const created = await client.post("/api/trips", requirements());
    assert.equal(created.status, 201, JSON.stringify(created.json));
    const trip = created.json.data;
    assert.equal(trip.costs.parkFees, 450);
    assert.equal(trip.parkFees.length, 1);
    assert.equal(trip.parkFees[0].verificationStatus, "estimated");

    // The area's fee changes later: the saved trip keeps the figure it was planned with.
    await ProtectedArea.updateOne({ slug: "chitwan-national-park" }, { "fees.nepali": 999 });
    const again = await client.get(`/api/trips/${trip.id}`);
    assert.equal(again.json.data.costs.parkFees, 450);

    const regenerated = await client.post(`/api/trips/${trip.id}/regenerate`, { baseVersion: trip.version });
    assert.equal(regenerated.status, 200, JSON.stringify(regenerated.json));
    assert.equal(regenerated.json.data.costs.parkFees, 999 * 3);
    await ProtectedArea.updateOne({ slug: "chitwan-national-park" }, { "fees.nepali": 150 });
  });
});
