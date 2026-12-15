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

describe("a trip's checklist", () => {
  let server;
  let base;
  let counter = 0;

  async function signUpWithTrip() {
    const client = new TestClient(base, env.clientOrigins[0]);
    const res = await client.post("/api/auth/register", {
      fullName: "Packing Person",
      email: `pack${++counter}@example.com`,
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

  it("is made from the trip the first time, and is not part of the trip object", async () => {
    const { client, tripId } = await signUpWithTrip();

    const res = await client.get(`/api/trips/${tripId}/checklist`);
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const ids = res.json.data.items.map((entry) => entry.id);
    assert.ok(ids.includes("doc-id") && ids.includes("trek-boots") && ids.includes("kids-snacks"));

    const trip = await client.get(`/api/trips/${tripId}`);
    assert.equal("checklist" in trip.json.data, false);
  });

  it("keeps ticks and added items, without touching the trip's version", async () => {
    const { client, tripId } = await signUpWithTrip();
    const before = (await client.get(`/api/trips/${tripId}`)).json.data;

    const items = (await client.get(`/api/trips/${tripId}/checklist`)).json.data.items;
    items[0].done = true;
    items.push({ id: "c-1", group: "Gear", label: "Phone tripod", done: false, custom: true });

    const saved = await client.request("PUT", `/api/trips/${tripId}/checklist`, { body: { items } });
    assert.equal(saved.status, 200, JSON.stringify(saved.json));

    const again = (await client.get(`/api/trips/${tripId}/checklist`)).json.data.items;
    assert.equal(again[0].done, true);
    assert.ok(again.some((entry) => entry.id === "c-1" && entry.custom));

    const after = (await client.get(`/api/trips/${tripId}`)).json.data;
    assert.equal(after.version, before.version);
    assert.equal(after.updatedAt, before.updatedAt);
  });

  it("can be reset to the suggestions", async () => {
    const { client, tripId } = await signUpWithTrip();
    await client.request("PUT", `/api/trips/${tripId}/checklist`, { body: { items: [] } });
    assert.deepEqual((await client.get(`/api/trips/${tripId}/checklist`)).json.data.items, []);

    const reset = await client.delete(`/api/trips/${tripId}/checklist`);
    assert.equal(reset.status, 200);
    assert.ok(reset.json.data.items.length > 10);
  });

  it("rejects a bad list", async () => {
    const { client, tripId } = await signUpWithTrip();
    const put = (items) => client.request("PUT", `/api/trips/${tripId}/checklist`, { body: { items } });
    const good = { id: "a", group: "Gear", label: "Rope", done: false };

    assert.equal((await put([{ ...good, group: "Nonsense" }])).status, 400);
    assert.equal((await put([{ ...good, label: "   " }])).status, 400);
    assert.equal((await put([good, good])).status, 400);
    assert.equal((await put(Array.from({ length: 81 }, (_, index) => ({ ...good, id: `i${index}` })))).status, 400);
    assert.equal((await client.request("PUT", `/api/trips/${tripId}/checklist`, { body: { items: [good], extra: 1 } })).status, 400);
  });

  it("belongs to the trip's owner only", async () => {
    const owner = await signUpWithTrip();
    const other = await signUpWithTrip();

    assert.equal((await other.client.get(`/api/trips/${owner.tripId}/checklist`)).status, 404);
    assert.equal((await other.client.request("PUT", `/api/trips/${owner.tripId}/checklist`, { body: { items: [] } })).status, 404);
    assert.equal((await other.client.delete(`/api/trips/${owner.tripId}/checklist`)).status, 404);
  });
});
