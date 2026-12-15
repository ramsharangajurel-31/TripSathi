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

describe("sharing a trip by link", () => {
  let server;
  let base;
  let counter = 0;

  async function signUpWithTrip() {
    const client = new TestClient(base, env.clientOrigins[0]);
    const res = await client.post("/api/auth/register", {
      fullName: "Sharing Person",
      email: `share${++counter}@example.com`,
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

  it("needs a signed-in owner to make a link, and keeps it for each trip's owner only", async () => {
    const owner = await signUpWithTrip();
    const other = await signUpWithTrip();
    const guest = new TestClient(base, env.clientOrigins[0]);

    assert.equal((await guest.request("POST", `/api/trips/${owner.tripId}/share`)).status, 401);
    assert.equal((await other.client.request("POST", `/api/trips/${owner.tripId}/share`)).status, 404);
    assert.equal((await other.client.get(`/api/trips/${owner.tripId}/share`)).status, 404);
    assert.equal((await other.client.delete(`/api/trips/${owner.tripId}/share`)).status, 404);
  });

  it("gives the same link when asked again, and shows the plan to anyone who has it", async () => {
    const { client, tripId } = await signUpWithTrip();
    const guest = new TestClient(base, env.clientOrigins[0]);

    assert.deepEqual((await client.get(`/api/trips/${tripId}/share`)).json.data, { shared: false });

    const first = (await client.request("POST", `/api/trips/${tripId}/share`)).json.data;
    const second = (await client.request("POST", `/api/trips/${tripId}/share`)).json.data;
    assert.equal(first.shared, true);
    assert.equal(first.token, second.token);

    const seen = await guest.get(`/api/shared/${first.token}`);
    assert.equal(seen.status, 200, JSON.stringify(seen.json));
    assert.ok(seen.json.data.days.length > 0 && seen.json.data.costs.total > 0);

    const text = JSON.stringify(seen.json.data);
    assert.ok(!text.includes(tripId));
    for (const key of ["user", "userId", "id", "notes", "description", "checklist", "shareToken"]) {
      assert.ok(!(key in seen.json.data), key);
    }

    // The trip itself never carries the token.
    const trip = (await client.get(`/api/trips/${tripId}`)).json.data;
    assert.ok(!("shareToken" in trip) && !("sharedAt" in trip));
  });

  it("stops working as soon as sharing is ended, and a new link is different", async () => {
    const { client, tripId } = await signUpWithTrip();
    const guest = new TestClient(base, env.clientOrigins[0]);

    const { token } = (await client.request("POST", `/api/trips/${tripId}/share`)).json.data;
    assert.equal((await guest.get(`/api/shared/${token}`)).status, 200);

    assert.deepEqual((await client.delete(`/api/trips/${tripId}/share`)).json.data, { shared: false });
    assert.equal((await guest.get(`/api/shared/${token}`)).status, 404);

    const again = (await client.request("POST", `/api/trips/${tripId}/share`)).json.data;
    assert.notEqual(again.token, token);
  });

  it("stops working when the trip is deleted, and answers the same for any bad token", async () => {
    const { client, tripId } = await signUpWithTrip();
    const guest = new TestClient(base, env.clientOrigins[0]);

    const { token } = (await client.request("POST", `/api/trips/${tripId}/share`)).json.data;
    await client.delete(`/api/trips/${tripId}`);
    assert.equal((await guest.get(`/api/shared/${token}`)).status, 404);

    const unknown = await guest.get(`/api/shared/${"A".repeat(32)}`);
    const malformed = await guest.get("/api/shared/not-a-token");
    assert.equal(unknown.status, 404);
    assert.equal(malformed.status, 404);
    assert.equal(unknown.json.error?.code ?? unknown.json.code, malformed.json.error?.code ?? malformed.json.code);
  });
});
