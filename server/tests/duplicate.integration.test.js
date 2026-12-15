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

describe("plan again (duplicate a trip)", () => {
  let server;
  let base;
  let counter = 0;

  async function signUpWithTrip() {
    const client = new TestClient(base, env.clientOrigins[0]);
    const res = await client.post("/api/auth/register", {
      fullName: "Repeat Person",
      email: `dup${++counter}@example.com`,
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

  const copy = (client, tripId, body) => client.request("POST", `/api/trips/${tripId}/duplicate`, { body });

  it("makes a new trip with the same plan on new dates", async () => {
    const { client, tripId } = await signUpWithTrip();
    const original = (await client.get(`/api/trips/${tripId}`)).json.data;
    const newDeparture = addDays(todayISO(), 200);

    const res = await copy(client, tripId, { departureDate: newDeparture });
    assert.equal(res.status, 201, JSON.stringify(res.json));

    const made = res.json.data;
    assert.notEqual(made.id, original.id);
    assert.equal(made.departureDate, newDeparture);
    assert.equal(made.returnDate, addDays(newDeparture, original.days.length - 1));
    assert.equal(made.days.length, original.days.length);
    assert.match(made.title, /\(copy\)$/);
    assert.deepEqual(made.destinationIds, original.destinationIds);
    assert.equal(made.saved, false);
    assert.equal(made.version, 1);
    assert.ok(made.generationNotes.some((note) => /Copied from/.test(note)));

    const untouched = (await client.get(`/api/trips/${tripId}`)).json.data;
    assert.equal(untouched.departureDate, original.departureDate);
    assert.equal(untouched.version, original.version);
  });

  it("does not carry over the checklist, spending or share link", async () => {
    const { client, tripId } = await signUpWithTrip();
    await client.request("POST", `/api/trips/${tripId}/share`);
    const trip = (await client.get(`/api/trips/${tripId}`)).json.data;
    await client.request("PUT", `/api/trips/${tripId}/expenses`, {
      body: { items: [{ id: "a", date: trip.departureDate, category: "food", amount: 300 }] },
    });

    const made = (await copy(client, tripId, { departureDate: addDays(todayISO(), 120) })).json.data;
    assert.equal((await client.get(`/api/trips/${made.id}/expenses`)).json.data.items.length, 0);
    assert.deepEqual((await client.get(`/api/trips/${made.id}/share`)).json.data, { shared: false });
  });

  it("accepts a title, and refuses a past date or a bad date", async () => {
    const { client, tripId } = await signUpWithTrip();

    const titled = await copy(client, tripId, { departureDate: addDays(todayISO(), 90), title: "Pokhara again" });
    assert.equal(titled.json.data.title, "Pokhara again");

    assert.equal((await copy(client, tripId, { departureDate: addDays(todayISO(), -1) })).status, 400);
    assert.equal((await copy(client, tripId, { departureDate: "2027-02-30" })).status, 400);
    assert.equal((await copy(client, tripId, {})).status, 400);
    assert.equal((await copy(client, tripId, { departureDate: addDays(todayISO(), 90), extra: 1 })).status, 400);
  });

  it("is only for the trip's owner", async () => {
    const owner = await signUpWithTrip();
    const other = await signUpWithTrip();
    const guest = new TestClient(base, env.clientOrigins[0]);
    const body = { departureDate: addDays(todayISO(), 90) };

    assert.equal((await copy(other.client, owner.tripId, body)).status, 404);
    assert.equal((await copy(guest, owner.tripId, body)).status, 401);
  });
});
