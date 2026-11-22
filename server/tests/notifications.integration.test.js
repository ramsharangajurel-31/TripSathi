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
const { MAX_NOTIFICATIONS_PER_USER, createNotification } = await import("../src/services/notifications.service.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

const PASSWORD = "Test@12345";
const ORIGIN = env.clientOrigins[0];
const HIGH = { limit: 100000 };
const NO_SUCH = "0".repeat(24);

const departure = () => addDays(todayISO(), 60);
const requirements = (overrides = {}) => ({
  startingLocation: "Kathmandu",
  destinationIds: ["pokhara"],
  departureDate: departure(),
  returnDate: addDays(departure(), 3), // 4 days
  adults: 3,
  children: 0,
  budgetTotal: 45000,
  budgetCategory: "budget",
  interests: ["nature", "adventure", "photography"],
  preferences: { accommodation: "hotel", transport: "tourist-bus", intensity: "moderate", pace: "balanced" },
  ...overrides,
});

describe("notifications against a real database", () => {
  let server;
  let base;
  let counter = 0;

  const newClient = () => new TestClient(base, ORIGIN);

  async function signUp() {
    const client = newClient();
    const res = await client.post("/api/auth/register", {
      fullName: "Notified Person",
      email: `notified${++counter}@example.com`,
      phone: "9841234567",
      password: PASSWORD,
    });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return { client, user: res.json.data.user };
  }

  async function createTrip(client, overrides) {
    const res = await client.post("/api/trips", requirements(overrides));
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return res.json.data;
  }

  const list = async (client, query = "") => (await client.get(`/api/notifications${query}`)).json;
  const titles = async (client, query) => (await list(client, query)).data.map((item) => item.title);
  const unread = async (client) => (await client.get("/api/notifications/unread-count")).json.data.unreadCount;

  before(async () => {
    await connectTestDatabase();
    await clearCollections(User, RefreshToken, Trip, TripVersion, Notification);
    await seedTestCatalog();

    server = await listen(
      createApp({
        rateLimit: HIGH,
        authLimits: { register: HIGH, login: HIGH, refresh: HIGH, credentials: HIGH, tripCreate: HIGH, planning: HIGH },
      })
    );
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    server?.close();
    await clearCollections(User, RefreshToken, Trip, TripVersion, Notification, Activity, Attraction, Destination);
    await disconnectDatabase();
  });

  it("every notification route needs a signed-in user", async () => {
    const anonymous = newClient();
    const routes = [
      ["GET", "/api/notifications"],
      ["GET", "/api/notifications/unread-count"],
      ["PATCH", "/api/notifications/read-all"],
      ["PATCH", `/api/notifications/${NO_SUCH}/read`],
      ["DELETE", `/api/notifications/${NO_SUCH}`],
    ];

    for (const [method, path] of routes) {
      const res = await anonymous.request(method, path, method === "PATCH" ? { body: {} } : {});
      assert.equal(res.status, 401, `${method} ${path}`);
      assert.equal(res.json.error.code, "NOT_AUTHENTICATED");
    }
  });

  it("a new account gets a welcome notification, in the shape the frontend uses", async () => {
    const { client, user } = await signUp();
    const body = await list(client);

    assert.equal(body.data.length, 1);
    assert.deepEqual(body.meta, { page: 1, limit: 20, total: 1, totalPages: 1, unreadCount: 1 });
    assert.equal((await client.get("/api/notifications")).headers["cache-control"], "no-store");

    const [welcome] = body.data;
    assert.equal(welcome.title, "Welcome to TripSathi");
    assert.equal(welcome.type, "system");
    assert.equal(welcome.read, false);
    assert.equal(welcome.userId, user.id);
    assert.equal(welcome.link, null);
    assert.equal(welcome.tripId, null);
    assert.ok(welcome.createdAt);
    for (const key of ["user", "trip", "isRead", "dedupeKey", "_id", "__v"]) assert.equal(key in welcome, false, key);
  });

  it("creating a trip notifies with a link to it, and no budget alert when it fits", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);

    assert.deepEqual(await titles(client), ["Itinerary ready: 4-day Pokhara trip", "Welcome to TripSathi"]);

    const [ready] = (await list(client)).data;
    assert.equal(ready.type, "trip");
    assert.equal(ready.tripId, trip.id);
    assert.equal(ready.link, `/dashboard/trips/${trip.id}`);
    assert.equal(await unread(client), 2);
    assert.deepEqual(await titles(client, "?type=budget"), []);
  });

  it("an over-budget trip raises ONE alert, which goes when the trip fits and returns if it goes over again", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client, { budgetTotal: 20000 }); // costs NPR 29,610: over budget

    const alerts = async () => (await list(client, "?type=budget")).data;

    let [alert, ...others] = await alerts();
    assert.equal(others.length, 0);
    assert.equal(alert.title, "4-day Pokhara trip is over budget");
    assert.equal(alert.link, `/dashboard/trips/${trip.id}`);
    assert.doesNotMatch(alert.message, /\d/); // never any amounts: they would go stale

    // Still over budget after an unrelated edit: no second alert.
    assert.equal((await client.patch(`/api/trips/${trip.id}`, { baseVersion: 1, notes: "Still over" })).status, 200);
    assert.equal((await alerts()).length, 1);

    // Within budget: the alert is removed.
    assert.equal((await client.patch(`/api/trips/${trip.id}`, { baseVersion: 2, budgetTotal: 40000 })).status, 200);
    assert.equal((await alerts()).length, 0);

    // Over again: a fresh alert.
    assert.equal((await client.patch(`/api/trips/${trip.id}`, { baseVersion: 3, budgetTotal: 20000 })).status, 200);
    assert.equal((await alerts()).length, 1);

    // Regenerating without trimming leaves it over budget (NPR 36,225): still one alert.
    assert.equal((await client.post(`/api/trips/${trip.id}/regenerate`, { baseVersion: 4, fitBudget: false })).status, 200);
    assert.equal((await alerts()).length, 1);
  });

  it("saving a what-if simulation notifies about the copy", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);

    const copy = (await client.post(`/api/trips/${trip.id}/simulate/save`, { accommodation: "homestay" })).json.data;

    const [latest] = (await list(client)).data;
    assert.equal(latest.title, "What-if trip created: 4-day Pokhara trip (what-if)");
    assert.equal(latest.tripId, copy.id);
    assert.equal(latest.type, "trip");
  });

  it("marks one as read once, and repeating it changes nothing", async () => {
    const { client } = await signUp();
    await createTrip(client);
    assert.equal(await unread(client), 2);

    const [ready] = (await list(client)).data;
    const first = await client.patch(`/api/notifications/${ready.id}/read`);
    assert.equal(first.status, 200, JSON.stringify(first.json));
    assert.equal(first.json.data.read, true);
    assert.ok(first.json.data.readAt);
    assert.equal(await unread(client), 1);

    const again = await client.patch(`/api/notifications/${ready.id}/read`);
    assert.equal(again.json.data.readAt, first.json.data.readAt);
    assert.equal(await unread(client), 1);
  });

  it("marks everything as read, and a second time updates nothing", async () => {
    const alice = await signUp();
    const bob = await signUp();
    await createTrip(alice.client);

    const all = await alice.client.patch("/api/notifications/read-all");
    assert.equal(all.status, 200);
    assert.deepEqual(all.json.data, { updated: 2 });
    assert.equal(await unread(alice.client), 0);
    assert.deepEqual((await alice.client.patch("/api/notifications/read-all")).json.data, { updated: 0 });

    // Someone else's notifications are not affected.
    assert.equal(await unread(bob.client), 1);
  });

  it("deletes one notification; deleting it again is a 404", async () => {
    const { client } = await signUp();
    await createTrip(client);
    const [ready] = (await list(client)).data;

    const res = await client.delete(`/api/notifications/${ready.id}`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.data, { deleted: true, id: ready.id });

    assert.deepEqual(await titles(client), ["Welcome to TripSathi"]);
    assert.equal((await client.delete(`/api/notifications/${ready.id}`)).status, 404);
  });

  it("filters by read state and type, and pages", async () => {
    const { client } = await signUp();
    await createTrip(client, { budgetTotal: 20000 }); // welcome, ready, over budget
    const [alert, ready] = (await list(client)).data;
    assert.equal(alert.type, "budget");

    await client.patch(`/api/notifications/${ready.id}/read`);

    assert.equal((await list(client)).meta.total, 3);
    assert.equal((await list(client, "?read=false")).meta.total, 2);
    assert.equal((await list(client, "?read=true")).meta.total, 1);
    assert.deepEqual((await list(client, "?type=trip")).data.map((item) => item.id), [ready.id]);

    const page = await list(client, "?limit=1&page=2");
    assert.equal(page.data.length, 1);
    assert.equal(page.data[0].id, ready.id);
    assert.deepEqual(
      [page.meta.page, page.meta.limit, page.meta.total, page.meta.totalPages, page.meta.unreadCount],
      [2, 1, 3, 3, 2]
    );

    for (const bad of ["?read=maybe", "?type=spam", "?limit=1000", "?user=x"]) {
      assert.equal((await client.get(`/api/notifications${bad}`)).status, 400, bad);
    }
  });

  it("strangers get the same 404 as for a missing notification, and change nothing", async () => {
    const alice = await signUp();
    const bob = await signUp();
    const [welcome] = (await list(alice.client)).data;

    const missing = await alice.client.patch(`/api/notifications/${NO_SUCH}/read`);
    assert.equal(missing.status, 404);
    assert.equal(missing.json.error.code, "NOTIFICATION_NOT_FOUND");

    for (const res of [
      await bob.client.patch(`/api/notifications/${welcome.id}/read`),
      await bob.client.delete(`/api/notifications/${welcome.id}`),
      await bob.client.patch("/api/notifications/not-an-id/read"),
      await bob.client.delete("/api/notifications/not-an-id"),
    ]) {
      assert.equal(res.status, 404);
      assert.deepEqual(res.json.error, missing.json.error);
    }

    const intact = (await list(alice.client)).data[0];
    assert.equal(intact.id, welcome.id);
    assert.equal(intact.read, false);
  });

  it("deleting a trip removes its budget alert and keeps the other notifications, without a link", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client, { budgetTotal: 20000 });
    assert.equal((await list(client)).meta.total, 3);

    assert.equal((await client.delete(`/api/trips/${trip.id}`)).status, 200);

    const body = await list(client);
    assert.deepEqual(body.data.map((item) => item.title), ["Itinerary ready: 4-day Pokhara trip", "Welcome to TripSathi"]);
    assert.equal(body.data[0].link, null);
    assert.equal(body.data[0].tripId, null);
    assert.equal((await list(client, "?type=budget")).meta.total, 0);
  });

  it("keeps only the newest notifications of a user", async () => {
    const { user } = await signUp();
    await Notification.insertMany(
      Array.from({ length: MAX_NOTIFICATIONS_PER_USER + 5 }, (_, index) => ({
        user: user.id,
        type: "system",
        title: `Old ${index}`,
        message: "Filler",
      }))
    );

    await createNotification(user.id, { type: "system", title: "Newest", message: "Latest" });

    assert.equal(await Notification.countDocuments({ user: user.id }), MAX_NOTIFICATIONS_PER_USER);
    assert.ok(await Notification.exists({ user: user.id, title: "Newest" }));
    assert.equal(await Notification.exists({ user: user.id, title: "Old 0" }), null);
    assert.equal(await Notification.exists({ user: user.id, title: "Old 5" }), null);
    assert.ok(await Notification.exists({ user: user.id, title: "Old 6" }));
  });

  it("a failure to notify never stops the trip from being created", async () => {
    const { client } = await signUp();

    Notification.create = async () => {
      throw new Error("the notification store is down");
    };

    try {
      const res = await client.post("/api/trips", requirements());
      assert.equal(res.status, 201, JSON.stringify(res.json));
      assert.equal(res.json.data.costs.total, 36225);
      assert.equal(await Trip.countDocuments({ _id: res.json.data.id }), 1);
    } finally {
      delete Notification.create; // back to the real method
    }

    assert.deepEqual(await titles(client), ["Welcome to TripSathi"]); // only the welcome from sign-up
  });
});