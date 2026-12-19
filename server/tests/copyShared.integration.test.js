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

describe("copy a shared trip", () => {
  let server;
  let base;
  let counter = 0;

  async function signUp(label) {
    const client = new TestClient(base, env.clientOrigins[0]);
    const res = await client.post("/api/auth/register", {
      fullName: "Copy Person",
      email: `${label}${++counter}@example.com`,
      phone: "9841234567",
      password: "Test@12345",
    });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return client;
  }

  async function ownerWithSharedTrip() {
    const owner = await signUp("owner");
    const trip = await owner.post("/api/trips", { ...requirements(), notes: "Private owner note" });
    assert.equal(trip.status, 201, JSON.stringify(trip.json));
    const share = await owner.request("POST", `/api/trips/${trip.json.data.id}/share`);
    assert.equal(share.status, 200, JSON.stringify(share.json));
    return { owner, tripId: trip.json.data.id, token: share.json.data.token };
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

  const copy = (client, token, body) => client.request("POST", `/api/shared/${token}/copy`, { body });

  it("gives a signed-in visitor their own copy without the owner's private notes", async () => {
    const { owner, tripId, token } = await ownerWithSharedTrip();
    const visitor = await signUp("visitor");
    const newDeparture = addDays(todayISO(), 150);

    const res = await copy(visitor, token, { departureDate: newDeparture });
    assert.equal(res.status, 201, JSON.stringify(res.json));

    const made = res.json.data;
    assert.notEqual(made.id, tripId);
    assert.equal(made.departureDate, newDeparture);
    assert.equal(made.notes, "");
    assert.equal(made.saved, false);
    assert.ok(made.generationNotes.some((note) => /shared trip/.test(note)));
    assert.equal((await visitor.get(`/api/trips/${made.id}`)).status, 200);

    // The owner's trip is untouched, and still not the visitor's.
    assert.equal((await owner.get(`/api/trips/${tripId}`)).json.data.notes, "Private owner note");
    assert.equal((await visitor.get(`/api/trips/${tripId}`)).status, 404);
  });

  it("needs a sign-in, a working link and a valid date", async () => {
    const { owner, tripId, token } = await ownerWithSharedTrip();
    const visitor = await signUp("visitor");
    const guest = new TestClient(base, env.clientOrigins[0]);
    const body = { departureDate: addDays(todayISO(), 90) };

    assert.equal((await copy(guest, token, body)).status, 401);
    assert.equal((await copy(visitor, "x".repeat(32), body)).status, 404);
    assert.equal((await copy(visitor, "short", body)).status, 404);
    assert.equal((await copy(visitor, token, { departureDate: addDays(todayISO(), -1) })).status, 400);
    assert.equal((await copy(visitor, token, {})).status, 400);

    await owner.request("DELETE", `/api/trips/${tripId}/share`);
    assert.equal((await copy(visitor, token, body)).status, 404);
  });
});
