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

describe("own data: export and delete, and who may open what", () => {
  let server;
  let base;
  let counter = 0;

  async function signUpWithTrip() {
    const client = new TestClient(base, env.clientOrigins[0]);
    const email = `own${++counter}@example.com`;
    const res = await client.post("/api/auth/register", {
      fullName: "Own Person",
      email,
      phone: "9841234567",
      password: "Test@12345",
    });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    const trip = await client.post("/api/trips", requirements());
    assert.equal(trip.status, 201, JSON.stringify(trip.json));
    return { client, email, tripId: trip.json.data.id, userId: res.json.data.user.id };
  }

  before(async () => {
    await connectTestDatabase();
    await clearCollections(User, RefreshToken, Trip, TripVersion, Notification);
    await seedTestCatalog();
    server = await listen(
      createApp({
        rateLimit: { limit: 100000 },
        authLimits: { register: { limit: 100000 }, login: { limit: 100000 }, refresh: { limit: 100000 }, credentials: { limit: 100000 } },
      })
    );
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    server?.close();
    await clearCollections(User, RefreshToken, Trip, TripVersion, Notification, Activity, Attraction, Destination);
    await disconnectDatabase();
  });

  it("another traveller gets 404 (not 403) for every per-trip route, and cannot change anything", async () => {
    const owner = await signUpWithTrip();
    const other = await signUpWithTrip();
    const id = owner.tripId;

    for (const path of ["", "/readiness", "/calendar.ics", "/checklist", "/expenses", "/share", "/versions", "/optimize", "/feasibility"]) {
      const res = await other.client.get(`/api/trips/${id}${path}`);
      assert.equal(res.status, 404, `GET ${path || "/"} -> ${res.status}`);
    }
    assert.equal((await other.client.request("DELETE", `/api/trips/${id}`)).status, 404);
    assert.equal((await other.client.request("POST", `/api/trips/${id}/share`)).status, 404);

    const still = await owner.client.get(`/api/trips/${id}`);
    assert.equal(still.status, 200);
  });

  it("a traveller is refused (403) on every administrator route", async () => {
    const { client } = await signUpWithTrip();
    for (const path of ["/api/admin/users", "/api/admin/system", "/api/admin/ai-usage", "/api/admin/audit-log"]) {
      const res = await client.get(path);
      assert.equal(res.status, 403, `${path} -> ${res.status}`);
    }
  });

  it("exports own data without secrets, and nobody else's", async () => {
    const mine = await signUpWithTrip();
    await signUpWithTrip(); // someone else with a trip

    const res = await mine.client.get("/api/users/me/export");
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.match(res.headers["content-disposition"] ?? "", /attachment/);
    assert.equal(res.headers["cache-control"], "no-store");

    const data = res.json.data;
    assert.equal(data.profile.email, mine.email);
    assert.equal(data.trips.length, 1);
    assert.equal(data.trips[0].id, mine.tripId);

    const text = res.text ?? JSON.stringify(res.json);
    assert.equal(/passwordHash|tokenVersion|shareToken|"\$2[aby]\$/.test(text), false, "no secrets in the export");
  });

  it("refuses deletion without the right password and changes nothing", async () => {
    const mine = await signUpWithTrip();

    const none = await mine.client.request("DELETE", "/api/users/me", { body: {} });
    assert.equal(none.status, 400);
    const wrong = await mine.client.request("DELETE", "/api/users/me", { body: { password: "Wrong@12345" } });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.json.error.code, "INVALID_CURRENT_PASSWORD");

    assert.ok(await User.findById(mine.userId));
    assert.equal(await Trip.countDocuments({ user: mine.userId }), 1);
  });

  it("deletes the account, trips, notifications and sessions; others are untouched", async () => {
    const mine = await signUpWithTrip();
    const other = await signUpWithTrip();

    const res = await mine.client.request("DELETE", "/api/users/me", { body: { password: "Test@12345" } });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.data.removed.trips, 1);

    assert.equal(await User.findById(mine.userId), null);
    assert.equal(await Trip.countDocuments({ user: mine.userId }), 0);
    assert.equal(await RefreshToken.countDocuments({ user: mine.userId }), 0);

    // The old cookies no longer work, and the email can no longer sign in.
    assert.equal((await mine.client.get("/api/auth/me")).status, 401);
    const login = await new TestClient(base, env.clientOrigins[0]).post("/api/auth/login", { email: mine.email, password: "Test@12345" });
    assert.equal(login.status, 401);

    assert.equal((await other.client.get(`/api/trips/${other.tripId}`)).status, 200);
  });

  it("an administrator cannot delete their own account this way", async () => {
    const { client, userId } = await signUpWithTrip();
    await User.updateOne({ _id: userId }, { $set: { role: "admin" } });
    const res = await client.request("DELETE", "/api/users/me", { body: { password: "Test@12345" } });
    assert.ok([403].includes(res.status), String(res.status));
    assert.equal(res.json.error.code, "CANNOT_DELETE_ADMIN");
    assert.ok(await User.findById(userId));
  });
});
