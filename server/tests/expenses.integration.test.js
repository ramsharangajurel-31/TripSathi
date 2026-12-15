import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, Attraction, Destination, Notification, RefreshToken, Trip, TripVersion, User } =
  await import("../src/models/index.js");
const { addDays, todayISO } = await import("../src/services/planner/dates.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

const departure = () => addDays(todayISO(), 60);
const requirements = () => ({
  startingLocation: "Kathmandu",
  destinationIds: ["pokhara"],
  departureDate: departure(),
  returnDate: addDays(departure(), 3),
  adults: 2,
  children: 1,
  budgetTotal: 60000,
  budgetCategory: "budget",
  interests: ["nature", "trekking"],
  preferences: { accommodation: "hotel", transport: "tourist-bus", intensity: "moderate", pace: "balanced" },
});

describe("a trip's spending", () => {
  let server;
  let base;
  let counter = 0;

  async function signUpWithTrip() {
    const client = new TestClient(base, env.clientOrigins[0]);
    const res = await client.post("/api/auth/register", {
      fullName: "Spending Person",
      email: `spend${++counter}@example.com`,
      phone: "9841234567",
      password: "Test@12345",
    });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    const trip = await client.post("/api/trips", requirements());
    assert.equal(trip.status, 201, JSON.stringify(trip.json));
    return { client, tripId: trip.json.data.id };
  }

  before(async () => {
    await connectTestDatabase();
    await clearCollections(User, RefreshToken, Trip, TripVersion, Notification);
    await seedTestCatalog();
    server = await listen(
      createApp({
        rateLimit: { limit: 100000 },
        authLimits: { register: { limit: 100000 }, login: { limit: 100000 }, refresh: { limit: 100000 } },
      })
    );
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    server?.close();
    await clearCollections(User, RefreshToken, Trip, TripVersion, Notification, Activity, Attraction, Destination);
    await disconnectDatabase();
  });

  const entry = (overrides = {}) => ({ id: "e1", date: "2027-03-10", category: "food", amount: 450, note: "Lunch", ...overrides });
  const put = (client, tripId, items) => client.request("PUT", `/api/trips/${tripId}/expenses`, { body: { items } });

  it("starts empty, with the estimates to compare against", async () => {
    const { client, tripId } = await signUpWithTrip();
    const res = await client.get(`/api/trips/${tripId}/expenses`);
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.deepEqual(res.json.data.items, []);
    assert.equal(res.json.data.summary.spent, 0);
    assert.ok(res.json.data.summary.estimate > 0);
  });

  it("keeps expenses and totals them, without touching the trip's version", async () => {
    const { client, tripId } = await signUpWithTrip();
    const before = (await client.get(`/api/trips/${tripId}`)).json.data;

    const saved = await put(client, tripId, [entry(), entry({ id: "e2", category: "transport", amount: 1000, note: "" })]);
    assert.equal(saved.status, 200, JSON.stringify(saved.json));
    assert.equal(saved.json.data.summary.spent, 1450);

    const again = (await client.get(`/api/trips/${tripId}/expenses`)).json.data;
    assert.equal(again.items.length, 2);
    assert.equal(again.summary.categories.find((category) => category.key === "food").spent, 450);

    const after = (await client.get(`/api/trips/${tripId}`)).json.data;
    assert.equal(after.version, before.version);
    assert.equal(after.updatedAt, before.updatedAt);
    assert.ok(!("expenses" in after));
  });

  it("rejects bad entries", async () => {
    const { client, tripId } = await signUpWithTrip();
    for (const bad of [
      entry({ amount: 0 }),
      entry({ amount: -5 }),
      entry({ amount: 10.5 }),
      entry({ amount: 10_000_001 }),
      entry({ category: "yachts" }),
      entry({ date: "2027-02-30" }),
      entry({ date: "tomorrow" }),
      entry({ note: "x".repeat(81) }),
    ]) {
      assert.equal((await put(client, tripId, [bad])).status, 400, JSON.stringify(bad));
    }
    assert.equal((await put(client, tripId, [entry(), entry()])).status, 400);
    assert.equal((await put(client, tripId, Array.from({ length: 301 }, (_, index) => entry({ id: `x${index}` })))).status, 400);
  });

  it("belongs to the trip's owner only", async () => {
    const owner = await signUpWithTrip();
    const other = await signUpWithTrip();
    const guest = new TestClient(base, env.clientOrigins[0]);

    assert.equal((await guest.get(`/api/trips/${owner.tripId}/expenses`)).status, 401);
    assert.equal((await other.client.get(`/api/trips/${owner.tripId}/expenses`)).status, 404);
    assert.equal((await put(other.client, owner.tripId, [entry()])).status, 404);
  });
});
