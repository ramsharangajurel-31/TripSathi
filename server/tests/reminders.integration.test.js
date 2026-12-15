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
const { resetReminderThrottle } = await import("../src/services/reminders.service.js");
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

describe("trip reminders", () => {
  let server;
  let base;
  let counter = 0;

  async function signUpWithTrip() {
    const client = new TestClient(base, env.clientOrigins[0]);
    const res = await client.post("/api/auth/register", {
      fullName: "Reminded Person",
      email: `remind${++counter}@example.com`,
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

  const titles = async (client) => (await client.get("/api/notifications")).json.data.map((item) => item.title);

  // Moves a trip's dates directly in the database, so it can be "soon" without waiting.
  const moveTrip = (tripId, daysAway, length = 4) =>
    Trip.updateOne({ _id: tripId }, { departureDate: addDays(todayISO(), daysAway), returnDate: addDays(todayISO(), daysAway + length - 1) });

  it("tells you when a trip is close, once, even if you delete the notification", async () => {
    const { client, tripId } = await signUpWithTrip();
    resetReminderThrottle();
    assert.ok(!(await titles(client)).some((title) => /starts in/.test(title)), "a trip 60 days away has no reminder");

    await moveTrip(tripId, 2);
    resetReminderThrottle();
    const first = (await client.get("/api/notifications")).json.data;
    const reminder = first.find((item) => /starts in 2 days/.test(item.title));
    assert.ok(reminder, JSON.stringify(first.map((item) => item.title)));
    assert.equal(reminder.type, "reminder");
    assert.equal(reminder.tripId, tripId);

    resetReminderThrottle();
    const again = (await client.get("/api/notifications")).json.data;
    assert.equal(again.filter((item) => /starts in 2 days/.test(item.title)).length, 1);

    await client.delete(`/api/notifications/${reminder.id}`);
    resetReminderThrottle();
    assert.ok(!(await titles(client)).some((title) => /starts in 2 days/.test(title)));
  });

  it("warns when spending reaches the budget", async () => {
    const { client, tripId } = await signUpWithTrip();
    const trip = (await client.get(`/api/trips/${tripId}`)).json.data;
    const spend = await client.request("PUT", `/api/trips/${tripId}/expenses`, {
      body: { items: [{ id: "a", date: trip.departureDate, category: "food", amount: trip.budget.total + 1 }] },
    });
    assert.equal(spend.status, 200, JSON.stringify(spend.json));

    resetReminderThrottle();
    assert.ok((await titles(client)).some((title) => /over budget on/.test(title)));
  });

  it("only looks at your own trips", async () => {
    const owner = await signUpWithTrip();
    const other = await signUpWithTrip();
    await moveTrip(owner.tripId, 1);

    resetReminderThrottle();
    assert.ok(!(await titles(other.client)).some((title) => /starts in/.test(title)));
  });
});
