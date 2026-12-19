import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

// Needs your Atlas TEST database, like the other *.integration tests.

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
const requirements = () => ({
  startingLocation: "Kathmandu",
  destinationIds: ["pokhara"],
  departureDate: departure(),
  returnDate: addDays(departure(), 3),
  adults: 2,
  children: 0,
  budgetTotal: 90000,
  budgetCategory: "standard",
  interests: ["nature"],
  preferences: { accommodation: "hotel", transport: "tourist-bus", intensity: "moderate", pace: "balanced" },
});

describe("advanced what-if against a real database", () => {
  let server;
  let user;
  let stranger;
  let trip;
  let counter = 0;
  const base = () => `http://127.0.0.1:${server.address().port}`;
  const wipe = () => clearCollections(User, RefreshToken, Trip, TripVersion, Destination, Attraction, Activity);

  async function signUp(label) {
    const client = new TestClient(base(), ORIGIN);
    const res = await client.post("/api/auth/register", { fullName: label, email: `wi${Date.now()}${++counter}@example.com`, phone: "9841234567", password: "Test@12345" });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return client;
  }

  before(async () => {
    await connectTestDatabase();
    await wipe();
    await seedTestCatalog();
    server = await listen(createApp({ rateLimit: HIGH, authLimits: { register: HIGH, login: HIGH, refresh: HIGH, credentials: HIGH, planning: HIGH, tripCreate: HIGH } }));
    user = await signUp("What If Traveller");
    stranger = await signUp("Someone Else");
    trip = (await user.post("/api/trips", requirements())).json.data;
  });

  after(async () => {
    server?.close();
    await wipe();
    await disconnectDatabase();
  });

  it("a new date is simulated with risk and emissions, and the saved trip keeps its date", async () => {
    const later = addDays(departure(), 30);
    const res = await user.post(`/api/trips/${trip.id}/simulate`, { departureDate: later });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.data.simulated.departureDate, later);
    assert.equal(res.json.data.replanned, false);
    assert.ok(res.json.data.risk.after.riskClass);
    assert.equal(typeof res.json.data.emissions.after, "number");
    assert.ok(res.json.data.scores.after.classification);

    const stored = await user.get(`/api/trips/${trip.id}`);
    assert.equal(stored.json.data.departureDate, departure());
  });

  it("a bad date or bad places are a 400", async () => {
    assert.equal((await user.post(`/api/trips/${trip.id}/simulate`, { departureDate: "2027-02-31" })).status, 400);
    assert.equal((await user.post(`/api/trips/${trip.id}/simulate`, { departureDate: "tomorrow" })).status, 400);
    assert.equal((await user.post(`/api/trips/${trip.id}/simulate`, { destinationIds: ["atlantis"] })).status, 400);
    assert.equal((await user.post(`/api/trips/${trip.id}/simulate`, { destinationIds: [] })).status, 400);
  });

  it("the board runs several scenarios, refuses more than 4, and needs sign-in and ownership", async () => {
    const ok = await user.post(`/api/trips/${trip.id}/simulate/compare`, { scenarios: [{ name: "Cheaper", accommodation: "homestay" }, { budgetTotal: 10000 }] });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.equal(ok.json.data.rows.length, 2);
    assert.equal(ok.json.data.rows[1].classification, "infeasible");
    assert.equal(ok.json.data.current.name, "Current plan");

    const five = await user.post(`/api/trips/${trip.id}/simulate/compare`, { scenarios: [{}, {}, {}, {}, {}] });
    assert.equal(five.status, 400);
    assert.equal((await user.post(`/api/trips/${trip.id}/simulate/compare`, { scenarios: [] })).status, 400);
    assert.equal((await stranger.post(`/api/trips/${trip.id}/simulate/compare`, { scenarios: [{}] })).status, 404);
    assert.equal((await new TestClient(base(), ORIGIN).post(`/api/trips/${trip.id}/simulate/compare`, { scenarios: [{}] })).status, 401);
  });

  it("sensitivity lists seven budgets and the minimum, and belongs to the owner", async () => {
    const res = await user.get(`/api/trips/${trip.id}/sensitivity`);
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.data.rows.length, 7);
    assert.ok(res.json.data.minimumBudget > 0);
    assert.equal((await stranger.get(`/api/trips/${trip.id}/sensitivity`)).status, 404);
    assert.equal((await user.get(`/api/trips/${trip.id}/sensitivity?priority=nope`)).status, 400);
  });

  it("a date change can be saved as a new trip with the new dates", async () => {
    const later = addDays(departure(), 30);
    const res = await user.post(`/api/trips/${trip.id}/simulate/save`, { departureDate: later });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    assert.equal(res.json.data.departureDate, later);
    assert.notEqual(res.json.data.id, trip.id);
  });
});
