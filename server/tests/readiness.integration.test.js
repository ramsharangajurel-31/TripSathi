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

describe("trip readiness and calendar export", () => {
  let server;
  let base;
  let counter = 0;

  async function signUpWithTrip() {
    const client = new TestClient(base, env.clientOrigins[0]);
    const res = await client.post("/api/auth/register", {
      fullName: "Ready Person",
      email: `ready${++counter}@example.com`,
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

  it("reports readiness for the owner and not for anyone else", async () => {
    const { client, tripId } = await signUpWithTrip();

    const res = await client.get(`/api/trips/${tripId}/readiness`);
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.ok(["ready", "almost", "not-ready"].includes(res.json.data.status));
    assert.equal("score" in res.json.data, false);
    assert.ok(res.json.data.items.some((entry) => entry.key === "packing" && entry.status === "todo"));
    assert.ok(res.json.data.items.some((entry) => entry.key === "confirm-transport" && entry.self));

    const stranger = new TestClient(base, env.clientOrigins[0]);
    await stranger.post("/api/auth/register", { fullName: "Other Person", email: `other${++counter}@example.com`, phone: "9841234568", password: "Test@12345" });
    assert.equal((await stranger.get(`/api/trips/${tripId}/readiness`)).status, 404);
    assert.equal((await stranger.get(`/api/trips/${tripId}/calendar.ics`)).status, 404);
    assert.equal((await new TestClient(base, env.clientOrigins[0]).get(`/api/trips/${tripId}/readiness`)).status, 401);
  });

  it("keeps confirmations without touching the trip's version, and refuses unknown ones", async () => {
    const { client, tripId } = await signUpWithTrip();
    const before = (await client.get(`/api/trips/${tripId}`)).json.data;

    const saved = await client.request("PUT", `/api/trips/${tripId}/readiness`, { body: { confirmed: ["transport", "stay"] } });
    assert.equal(saved.status, 200, JSON.stringify(saved.json));
    const byKey = Object.fromEntries(saved.json.data.items.map((entry) => [entry.key, entry.status]));
    assert.equal(byKey["confirm-transport"], "ready");
    assert.equal(byKey["confirm-documents"], "todo");

    const after = (await client.get(`/api/trips/${tripId}`)).json.data;
    assert.equal(after.version, before.version);
    assert.equal(after.updatedAt, before.updatedAt);
    assert.equal("readinessConfirmed" in after, false);

    const bad = await client.request("PUT", `/api/trips/${tripId}/readiness`, { body: { confirmed: ["visa-verified"] } });
    assert.equal(bad.status, 400);
  });

  it("downloads the trip as a calendar file", async () => {
    const { client, tripId } = await signUpWithTrip();
    const res = await client.get(`/api/trips/${tripId}/calendar.ics`);
    assert.equal(res.status, 200);
    assert.match(res.headers["content-type"], /text\/calendar/);
    assert.match(res.headers["content-disposition"], /attachment; filename="tripsathi-.+\.ics"/);
    assert.ok(res.text.startsWith("BEGIN:VCALENDAR\r\n"));
    assert.ok((res.text.match(/BEGIN:VEVENT/g) || []).length >= 4); // trip + 4 days
  });
});
