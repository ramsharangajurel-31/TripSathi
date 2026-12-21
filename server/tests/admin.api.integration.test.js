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
const { lastMonths } = await import("../src/services/adminStats.service.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

const PASSWORD = "Test@12345";
const ORIGIN = env.clientOrigins[0];
const HIGH = { limit: 100000 };
const NO_SUCH_ID = "0".repeat(24);

const daily = (stay, food, localTransport) => ({ stay, food, localTransport });
const destinationBody = (overrides = {}) => ({
  name: "Test Valley",
  tagline: "A quiet valley for tests",
  description: "A test destination with enough description text to pass validation.",
  province: "Bagmati Province",
  interests: ["nature", "culture"],
  bestSeason: "Oct – Nov",
  altitudeM: 900,
  recommendedDays: 3,
  costPerDay: { budget: daily(1000, 800, 200), standard: daily(2500, 1500, 400), premium: daily(8000, 3500, 1200) },
  fromKathmandu: { distanceKm: 200, hours: 6, mode: "Tourist bus" },
  ...overrides,
});

const attractionBody = (destination, overrides = {}) => ({
  destination,
  name: "Old Fort",
  type: "Historical site",
  description: "A fort for tests.",
  entryFee: 200,
  visitDurationHours: 1.5,
  ...overrides,
});

const activityBody = (destination, overrides = {}) => ({
  destination,
  name: "Valley Walk",
  description: "A walk for tests.",
  category: "nature",
  durationHours: 2,
  costPerPerson: 0,
  ...overrides,
});

describe("the admin API against a real database", () => {
  let server;
  let base;
  let counter = 0;

  const newClient = () => new TestClient(base, ORIGIN);

  async function signUp(fullName, email) {
    const client = newClient();
    const res = await client.post("/api/auth/register", {
      fullName,
      email: email ?? `person${++counter}@example.com`,
      phone: "9841234567",
      password: PASSWORD,
    });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return { client, user: res.json.data.user };
  }

  async function adminClient() {
    const { client, user } = await signUp("Admin Person", `admin${++counter}@example.com`);
    await User.updateOne({ _id: user.id }, { role: "admin" });
    return { client, user };
  }

  const wipe = () =>
    clearCollections(User, RefreshToken, Trip, TripVersion, Notification, Destination, Attraction, Activity);

  before(async () => {
    await connectTestDatabase();
    await wipe();
    server = await listen(
      createApp({
        rateLimit: HIGH,
        authLimits: { register: HIGH, login: HIGH, refresh: HIGH, credentials: HIGH, tripCreate: HIGH },
      })
    );
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    server?.close();
    await wipe();
    await disconnectDatabase();
  });

  it("every admin route refuses visitors (401) and travelers (403)", async () => {
    const { client: traveler } = await signUp("Plain Traveler");
    const routes = [
      ["GET", "/api/admin/overview"],
      ["GET", `/api/admin/users/${NO_SUCH_ID}`],
      ["PATCH", `/api/admin/users/${NO_SUCH_ID}/status`],
      ["DELETE", `/api/admin/users/${NO_SUCH_ID}`],
      ["GET", "/api/admin/destinations"],
      ["POST", "/api/admin/destinations"],
      ["PATCH", "/api/admin/destinations/pokhara"],
      ["DELETE", "/api/admin/destinations/pokhara"],
      ["GET", "/api/admin/attractions"],
      ["POST", "/api/admin/attractions"],
      ["DELETE", `/api/admin/attractions/${NO_SUCH_ID}`],
      ["GET", "/api/admin/activities"],
      ["POST", "/api/admin/activities"],
      ["DELETE", `/api/admin/activities/${NO_SUCH_ID}`],
    ];

    for (const [method, path] of routes) {
      const anonymous = await newClient().request(method, path, { body: method === "GET" ? undefined : {} });
      assert.equal(anonymous.status, 401, `${method} ${path}`);

      const refused = await traveler.request(method, path, { body: method === "GET" ? undefined : {} });
      assert.equal(refused.status, 403, `${method} ${path}`);
    }
  });

  it("creates, edits, hides and shows a destination", async () => {
    await wipe();
    const { client: admin } = await adminClient();

    const created = await admin.post("/api/admin/destinations", destinationBody());
    assert.equal(created.status, 201, JSON.stringify(created.json));
    assert.equal(created.json.data.slug, "test-valley");
    assert.equal(created.json.data.status, "active");
    assert.deepEqual(created.json.data.counts, { attractions: 0, activities: 0 });
    assert.equal("nameKey" in created.json.data, false);

    // Public catalog shows it.
    assert.equal((await newClient().get("/api/destinations/test-valley")).status, 200);

    // The same name again is refused.
    const duplicate = await admin.post("/api/admin/destinations", destinationBody());
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.json.error.code, "DUPLICATE");

    // Edit.
    const edited = await admin.patch("/api/admin/destinations/test-valley", { tagline: "A changed tagline", popular: true });
    assert.equal(edited.status, 200, JSON.stringify(edited.json));
    assert.equal(edited.json.data.tagline, "A changed tagline");
    assert.equal(edited.json.data.popular, true);
    assert.equal(edited.json.data.slug, "test-valley");

    // Hide: the public catalog stops showing it, the admin list still does.
    const hidden = await admin.patch("/api/admin/destinations/test-valley", { status: "inactive" });
    assert.equal(hidden.json.data.status, "inactive");
    assert.equal((await newClient().get("/api/destinations/test-valley")).status, 404);

    const adminList = await admin.get("/api/admin/destinations?status=inactive");
    assert.equal(adminList.json.meta.total, 1);
    assert.equal(adminList.json.data[0].slug, "test-valley");

    // Show again.
    await admin.patch("/api/admin/destinations/test-valley", { status: "active" });
    assert.equal((await newClient().get("/api/destinations/test-valley")).status, 200);
  });

  it("rejects bad destination data with a list of fields", async () => {
    await wipe();
    const { client: admin } = await adminClient();

    const unknownKey = await admin.post("/api/admin/destinations", destinationBody({ nameKey: "x" }));
    assert.equal(unknownKey.status, 400);

    const shape = await admin.post("/api/admin/destinations", destinationBody({ altitudeM: -5, interests: [] }));
    assert.equal(shape.status, 400);
    assert.equal(shape.json.error.code, "VALIDATION_ERROR");
    const fields = shape.json.error.details.map((item) => item.field);
    assert.ok(fields.includes("altitudeM") && fields.includes("interests"), fields.join());

    // The model's own rule: coordinates must be inside Nepal.
    const abroad = await admin.post("/api/admin/destinations", destinationBody({ location: { coordinates: [10, 10] } }));
    assert.equal(abroad.status, 400);
    assert.ok(abroad.json.error.details.some((item) => item.field.startsWith("location")));

    // "Verified" needs a date and a real source.
    const verified = await admin.post("/api/admin/destinations", destinationBody({ verificationStatus: "verified" }));
    assert.equal(verified.status, 400);

    // The slug can never be changed; an empty update is refused.
    await admin.post("/api/admin/destinations", destinationBody());
    assert.equal((await admin.patch("/api/admin/destinations/test-valley", { slug: "other" })).status, 400);
    assert.equal((await admin.patch("/api/admin/destinations/test-valley", {})).status, 400);
    assert.equal((await admin.patch("/api/admin/destinations/no-such-place", { popular: true })).status, 404);
  });

  it("manages attractions and activities, including hiding and filters", async () => {
    await wipe();
    const { client: admin } = await adminClient();
    await admin.post("/api/admin/destinations", destinationBody());
    await admin.post("/api/admin/destinations", destinationBody({ name: "Other Town" }));

    const fort = await admin.post("/api/admin/attractions", attractionBody("test-valley"));
    assert.equal(fort.status, 201, JSON.stringify(fort.json));
    assert.equal(fort.json.data.destination.slug, "test-valley");
    assert.equal(fort.json.data.entryFee, 200);

    // Same name twice in one destination: refused. In another destination: fine.
    assert.equal((await admin.post("/api/admin/attractions", attractionBody("test-valley"))).status, 409);
    assert.equal((await admin.post("/api/admin/attractions", attractionBody("other-town"))).status, 201);
    assert.equal((await admin.post("/api/admin/attractions", attractionBody("atlantis"))).status, 404);

    // "Free" (0) and "unknown" (null) are different things.
    const free = await admin.patch(`/api/admin/attractions/${fort.json.data.id}`, { entryFee: 0 });
    assert.equal(free.json.data.entryFee, 0);
    const unknown = await admin.patch(`/api/admin/attractions/${fort.json.data.id}`, { entryFee: null });
    assert.equal(unknown.json.data.entryFee, null);

    // Renaming works, and a clashing name is refused.
    const second = await admin.post("/api/admin/attractions", attractionBody("test-valley", { name: "River Bank" }));
    assert.equal((await admin.patch(`/api/admin/attractions/${second.json.data.id}`, { name: "Old Fort" })).status, 409);
    assert.equal((await admin.patch(`/api/admin/attractions/${second.json.data.id}`, { name: "River Walk" })).status, 200);

    // The destination cannot be changed through an edit.
    assert.equal((await admin.patch(`/api/admin/attractions/${second.json.data.id}`, { destination: "other-town" })).status, 400);

    // Hide one, then filter.
    await admin.patch(`/api/admin/attractions/${second.json.data.id}`, { status: "inactive" });
    const inactive = await admin.get("/api/admin/attractions?status=inactive");
    assert.deepEqual(inactive.json.data.map((item) => item.name), ["River Walk"]);
    assert.equal((await admin.get("/api/admin/attractions?destination=test-valley")).json.meta.total, 2);
    assert.equal((await admin.get("/api/admin/attractions?destination=other-town")).json.meta.total, 1);
    assert.equal((await admin.get("/api/admin/attractions?type=Historical%20site&q=fort")).json.meta.total, 2);
    assert.equal((await admin.get("/api/admin/attractions?destination=atlantis")).status, 404);

    // Activities.
    const walk = await admin.post("/api/admin/activities", activityBody("test-valley"));
    assert.equal(walk.status, 201, JSON.stringify(walk.json));
    assert.equal((await admin.post("/api/admin/activities", activityBody("test-valley"))).status, 409);
    assert.equal((await admin.post("/api/admin/activities", activityBody("test-valley", { name: "Bad", durationHours: 0 }))).status, 400);

    const changed = await admin.patch(`/api/admin/activities/${walk.json.data.id}`, { costPerPerson: 500, intensity: "moderate" });
    assert.equal(changed.json.data.costPerPerson, 500);
    assert.equal(changed.json.data.intensity, "moderate");
    assert.equal((await admin.get("/api/admin/activities?category=nature")).json.meta.total, 1);

    // Counts on the destination list.
    const list = await admin.get("/api/admin/destinations?sort=name");
    const valley = list.json.data.find((item) => item.slug === "test-valley");
    assert.deepEqual(valley.counts, { attractions: 2, activities: 1 });

    // Delete one record.
    const removed = await admin.delete(`/api/admin/activities/${walk.json.data.id}`);
    assert.equal(removed.status, 200);
    assert.equal((await admin.get(`/api/admin/activities/${walk.json.data.id}`)).status, 404);
    assert.equal((await admin.delete(`/api/admin/activities/${NO_SUCH_ID}`)).status, 404);
  });

  it("deleting a destination removes its attractions and activities only", async () => {
    await wipe();
    const { client: admin } = await adminClient();
    await admin.post("/api/admin/destinations", destinationBody());
    await admin.post("/api/admin/destinations", destinationBody({ name: "Other Town" }));
    await admin.post("/api/admin/attractions", attractionBody("test-valley"));
    await admin.post("/api/admin/activities", activityBody("test-valley"));
    await admin.post("/api/admin/attractions", attractionBody("other-town"));

    const res = await admin.delete("/api/admin/destinations/test-valley");
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.data.removed, { attractions: 1, activities: 1 });

    assert.equal(await Destination.countDocuments({}), 1);
    assert.equal(await Attraction.countDocuments({}), 1);
    assert.equal(await Activity.countDocuments({}), 0);
    assert.equal((await admin.delete("/api/admin/destinations/test-valley")).status, 404);
  });

  it("admin catalog edits reach the planner", async () => {
    await wipe();
    const { client: admin } = await adminClient();
    const { client: traveler } = await signUp("Planner Person");
    await seedTestCatalog();

    const preview = {
      startingLocation: "Kathmandu",
      destinationIds: ["pokhara"],
      departureDate: addDays(todayISO(), 60),
      returnDate: addDays(todayISO(), 63),
      adults: 2,
      children: 0,
      budgetTotal: 80000,
      budgetCategory: "budget",
      interests: ["nature"],
      preferences: { accommodation: "hotel", transport: "tourist-bus", intensity: "moderate", pace: "balanced" },
    };

    assert.equal((await traveler.post("/api/trips", preview)).status, 201);

    // Hide the destination: planning for it must now be refused.
    await admin.patch("/api/admin/destinations/pokhara", { status: "inactive" });
    const refused = await traveler.post("/api/trips", preview);
    assert.equal(refused.status, 400, JSON.stringify(refused.json));

    await admin.patch("/api/admin/destinations/pokhara", { status: "active" });
    assert.equal((await traveler.post("/api/trips", preview)).status, 201);
  });

  it("manages users: details, deactivate, reactivate, and the self-protection rules", async () => {
    await wipe();
    const { client: admin, user: adminUser } = await adminClient();
    const { client: traveler, user: travelerUser } = await signUp("Target Traveler", "target@example.com");

    const details = await admin.get(`/api/admin/users/${travelerUser.id}`);
    assert.equal(details.status, 200);
    assert.equal(details.json.data.email, "target@example.com");
    assert.equal(details.json.data.tripCount, 0);
    for (const key of ["passwordHash", "tokenVersion"]) assert.equal(key in details.json.data, false);
    assert.equal((await admin.get(`/api/admin/users/${NO_SUCH_ID}`)).status, 404);
    assert.equal((await admin.get("/api/admin/users/not-an-id")).status, 400);

    // Deactivating takes effect on the very next request, and ends the sessions.
    assert.equal((await traveler.get("/api/trips")).status, 200);
    const off = await admin.patch(`/api/admin/users/${travelerUser.id}/status`, { status: "inactive" });
    assert.equal(off.status, 200);
    assert.equal(off.json.data.status, "inactive");

    assert.equal((await traveler.get("/api/trips")).status, 403);
    assert.equal(await RefreshToken.countDocuments({ user: travelerUser.id, revokedAt: null }), 0);

    const login = await newClient().post("/api/auth/login", { email: "target@example.com", password: PASSWORD });
    assert.equal(login.status, 403);
    assert.equal(login.json.error.code, "ACCOUNT_INACTIVE");

    const on = await admin.patch(`/api/admin/users/${travelerUser.id}/status`, { status: "active" });
    assert.equal(on.json.data.status, "active");
    const again = await newClient().post("/api/auth/login", { email: "target@example.com", password: PASSWORD });
    assert.equal(again.status, 200);

    // Rules.
    assert.equal((await admin.patch(`/api/admin/users/${travelerUser.id}/status`, { status: "banned" })).status, 400);
    assert.equal((await admin.patch(`/api/admin/users/${travelerUser.id}/status`, { status: "active", role: "admin" })).status, 400);

    const self = await admin.patch(`/api/admin/users/${adminUser.id}/status`, { status: "inactive" });
    assert.equal(self.status, 409);
    assert.equal(self.json.error.code, "CANNOT_MODIFY_SELF");
    assert.equal((await admin.delete(`/api/admin/users/${adminUser.id}`)).status, 409);

    const { user: otherAdmin } = await adminClient();
    const protectedAdmin = await admin.delete(`/api/admin/users/${otherAdmin.id}`);
    assert.equal(protectedAdmin.status, 403);
    assert.equal(protectedAdmin.json.error.code, "CANNOT_DELETE_ADMIN");
  });

  it("deleting a user removes their trips, versions, notifications and sessions", async () => {
    await wipe();
    await seedTestCatalog();
    const { client: admin } = await adminClient();
    const { client: traveler, user: travelerUser } = await signUp("Doomed Traveler", "doomed@example.com");
    const { user: bystander } = await signUp("Bystander", "bystander@example.com");

    const trip = await traveler.post("/api/trips", {
      startingLocation: "Kathmandu",
      destinationIds: ["pokhara"],
      departureDate: addDays(todayISO(), 60),
      returnDate: addDays(todayISO(), 63),
      adults: 2,
      children: 0,
      budgetTotal: 80000,
      budgetCategory: "budget",
      interests: ["nature"],
      preferences: { accommodation: "hotel", transport: "tourist-bus", intensity: "moderate", pace: "balanced" },
    });
    assert.equal(trip.status, 201, JSON.stringify(trip.json));

    const before = await admin.get(`/api/admin/users/${travelerUser.id}`);
    assert.equal(before.json.data.tripCount, 1);
    assert.ok(before.json.data.notificationCount >= 1);

    const list = await admin.get("/api/admin/users?q=doomed");
    assert.equal(list.json.data[0].tripCount, 1);

    const res = await admin.delete(`/api/admin/users/${travelerUser.id}`);
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.data.removed.trips, 1);

    assert.equal(await User.countDocuments({ _id: travelerUser.id }), 0);
    for (const Model of [Trip, TripVersion, Notification, RefreshToken]) {
      assert.equal(await Model.countDocuments({ user: travelerUser.id }), 0, Model.modelName);
    }
    assert.equal(await Notification.countDocuments({ user: bystander.id }) >= 1, true, "other users keep theirs");

    const login = await newClient().post("/api/auth/login", { email: "doomed@example.com", password: PASSWORD });
    assert.equal(login.status, 401);
    assert.equal((await admin.delete(`/api/admin/users/${travelerUser.id}`)).status, 404);
  });

  it("the overview adds up and never exposes trip titles", async () => {
    await wipe();
    await seedTestCatalog();
    const { client: admin } = await adminClient();
    const { client: traveler } = await signUp("Stats Traveler");

    const make = (budgetCategory) =>
      traveler.post("/api/trips", {
        startingLocation: "Kathmandu",
        destinationIds: ["pokhara"],
        departureDate: addDays(todayISO(), 60),
        returnDate: addDays(todayISO(), 63),
        adults: 2,
        children: 0,
        budgetTotal: 80000,
        budgetCategory,
        interests: ["nature"],
        preferences: { accommodation: "hotel", transport: "tourist-bus", intensity: "moderate", pace: "balanced" },
      });
    assert.equal((await make("budget")).status, 201);
    assert.equal((await make("budget")).status, 201);
    assert.equal((await make("standard")).status, 201);

    const res = await admin.get("/api/admin/overview");
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const data = res.json.data;

    assert.equal(data.counts.users, 2);
    assert.equal(data.counts.administrators, 1);
    assert.equal(data.counts.travelers, 1);
    assert.equal(data.counts.trips, 3);
    assert.equal(data.counts.destinations.total, await Destination.countDocuments({}));
    assert.equal(data.counts.activities.total, await Activity.countDocuments({}));

    assert.equal(data.thisMonth.trips, 3);
    assert.equal(data.thisMonth.users, 2);
    for (const key of ["destinationsNoPhoto", "destinationsNoLocation", "attractionsNoLocation", "destinationsUnverified", "attractionsUnverified", "attractionsFeeUnknown", "routeLegsEstimated", "parkFeesUnverified", "riskProfilesTotal", "riskProfilesUnverified", "festivalDatesPending"]) {
      assert.ok(Number.isInteger(data.health[key]) && data.health[key] >= 0, key);
    }
    assert.equal(data.health.destinationsUnverified, await Destination.countDocuments({ status: "active", verificationStatus: { $ne: "verified" } }));

    assert.equal(data.tripsPerMonth.length, 6);
    assert.deepEqual(data.tripsPerMonth.map((item) => item.month), lastMonths());
    assert.equal(data.tripsPerMonth.at(-1).value, 3);

    assert.deepEqual(data.budgetLevels, [
      { level: "budget", value: 2 },
      { level: "standard", value: 1 },
      { level: "premium", value: 0 },
    ]);
    assert.deepEqual(data.mostPlanned, [{ slug: "pokhara", name: "Pokhara", value: 3 }]);
    assert.ok(data.recentUsers.length === 2 && data.recentActivity.length >= 3);
    assert.ok(data.recentActivity.some((item) => item.text.includes("planned a trip to Pokhara")));

    assert.equal(JSON.stringify(data).includes('"title"'), false, "trip titles stay private");
  });
});

describe("lastMonths", () => {
  it("lists the months oldest first and crosses year ends", () => {
    assert.deepEqual(lastMonths(3, new Date("2027-01-15T00:00:00Z")), ["2026-11", "2026-12", "2027-01"]);
    assert.equal(lastMonths(6).length, 6);
  });
});
