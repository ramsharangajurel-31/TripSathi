import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, Attraction, Destination, RefreshToken, Trip, TripVersion, User } = await import("../src/models/index.js");
const { addDays, todayISO } = await import("../src/services/planner/dates.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

const ORIGIN = env.clientOrigins[0];
const HIGH = { limit: 100000 };

const departure = () => addDays(todayISO(), 60);
const requirements = (overrides = {}) => ({
  startingLocation: "Kathmandu",
  destinationIds: ["pokhara"],
  departureDate: departure(),
  returnDate: addDays(departure(), 3),
  adults: 2,
  children: 0,
  budgetTotal: 90000,
  budgetCategory: "standard",
  interests: ["nature", "adventure"],
  preferences: { accommodation: "hotel", transport: "tourist-bus", intensity: "moderate", pace: "balanced" },
  ...overrides,
});

describe("scores through the API", () => {
  let server;
  let client;
  let trip;

  before(async () => {
    await connectTestDatabase();
    await clearCollections(User, RefreshToken, Trip, TripVersion);
    await seedTestCatalog();
    server = await listen(
      createApp({ rateLimit: HIGH, authLimits: { register: HIGH, login: HIGH, refresh: HIGH, planning: HIGH, tripCreate: HIGH } })
    );
    client = new TestClient(`http://127.0.0.1:${server.address().port}`, ORIGIN);
    const signup = await client.post("/api/auth/register", {
      fullName: "Score Tester",
      email: `score${Date.now()}@example.com`,
      phone: "9841234567",
      password: "Test@12345",
    });
    assert.equal(signup.status, 201, JSON.stringify(signup.json));
    const created = await client.post("/api/trips", requirements());
    assert.equal(created.status, 201, JSON.stringify(created.json));
    trip = created.json.data;
  });

  after(async () => {
    server?.close();
    await clearCollections(User, RefreshToken, Trip, TripVersion, Activity, Attraction, Destination);
    await disconnectDatabase();
  });

  it("optimize returns a class and score on every option, and accepts a priority", async () => {
    const res = await client.get(`/api/trips/${trip.id}/optimize?priority=comfort`);
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.ok(res.json.data.options.length > 0);
    for (const option of res.json.data.options) assert.ok(option.classification && typeof option.score === "number");
    assert.match(res.json.data.scoreDisclaimer, /not a verified/);
  });

  it("rejects an unknown priority with a 400", async () => {
    const res = await client.get(`/api/trips/${trip.id}/optimize?priority=cheapest-ever`);
    assert.equal(res.status, 400);
    assert.equal(res.json.error.code, "VALIDATION_ERROR");
  });

  it("alternatives accept a priority too", async () => {
    const res = await client.get(`/api/trips/${trip.id}/alternatives?priority=budget`);
    assert.equal(res.status, 200, JSON.stringify(res.json));
  });

  it("simulate returns before and after scores", async () => {
    const res = await client.post(`/api/trips/${trip.id}/simulate`, { accommodation: "homestay", priority: "budget" });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.ok(res.json.data.scores.before.classification);
    assert.equal(typeof res.json.data.scores.scoreChange, "number");
  });

  it("compare returns a fit result for each trip", async () => {
    const other = await client.post("/api/trips", requirements({ destinationIds: ["chitwan"] }));
    assert.equal(other.status, 201, JSON.stringify(other.json));
    const res = await client.post("/api/trips/compare", { a: trip.id, b: other.json.data.id, priority: "interests" });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.ok(res.json.data.a.fit.classification);
    assert.ok(["a", "b", null].includes(res.json.data.betterFit));
  });
});
