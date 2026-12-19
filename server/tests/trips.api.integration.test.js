import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, Destination, RefreshToken, Trip, TripVersion, User } = await import("../src/models/index.js");
const { addDays, todayISO } = await import("../src/services/planner/dates.js");
const { generateTrip } = await import("../src/services/planner/generator.js");
const { MAX_TRIPS_PER_USER } = await import("../src/services/trips.service.js");
const { planToTripData } = await import("../src/services/tripMapper.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");
const { TODAY, validInput } = await import("./support/plannerInput.js");
const { loadSeedCatalog } = await import("./support/seedCatalog.js");

const PASSWORD = "Test@12345";
const ORIGIN = env.clientOrigins[0];
const HIGH = { limit: 100000 };
const NO_SUCH_TRIP = "0".repeat(24);

// Dates are relative to the real clock, so these tests keep working as time passes.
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

describe("the trips API against a real database", () => {
  let server;
  let base;
  let counter = 0;

  const newClient = () => new TestClient(base, ORIGIN);

  async function signUp() {
    const client = newClient();
    const res = await client.post("/api/auth/register", {
      fullName: "Trip Owner",
      email: `owner${++counter}@example.com`,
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

  const findItem = (trip, name) =>
    trip.days.flatMap((day) => Object.values(day.slots).flat()).find((item) => item.name === name);

  before(async () => {
    await connectTestDatabase();
    await clearCollections(User, RefreshToken, Trip, TripVersion);
    await seedTestCatalog();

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
    await clearCollections(User, RefreshToken, Trip, TripVersion, Activity, Destination);
    await disconnectDatabase();
  });

  it("every trip route needs a signed-in user", async () => {
    const anonymous = newClient();
    const routes = [
      ["GET", "/api/trips"],
      ["POST", "/api/trips"],
      ["GET", `/api/trips/${NO_SUCH_TRIP}`],
      ["PATCH", `/api/trips/${NO_SUCH_TRIP}`],
      ["PATCH", `/api/trips/${NO_SUCH_TRIP}/saved`],
      ["DELETE", `/api/trips/${NO_SUCH_TRIP}`],
    ];

    for (const [method, path] of routes) {
      const res = await anonymous.request(method, path, method === "GET" || method === "DELETE" ? {} : { body: {} });
      assert.equal(res.status, 401, `${method} ${path}`);
      assert.equal(res.json.error.code, "NOT_AUTHENTICATED");
    }
  });

  it("creates a trip: the planner's verified NPR 36,225, version 1, a first snapshot", async () => {
    const { client, user } = await signUp();
    const res = await client.post("/api/trips", requirements());

    assert.equal(res.status, 201, JSON.stringify(res.json));
    assert.equal(res.headers["cache-control"], "no-store");

    const trip = res.json.data;
    assert.equal(trip.title, "4-day Pokhara trip");
    assert.equal(trip.userId, user.id);
    assert.equal(trip.version, 1);
    assert.equal(trip.saved, false);
    assert.equal(trip.status, "upcoming");
    assert.equal(trip.origin, "planner");
    assert.equal(trip.days.length, 4);
    assert.deepEqual(trip.generationNotes, []);
    assert.equal(trip.costs.total, 36225);
    assert.equal(trip.costs.remaining, 8775);
    assert.equal(trip.costs.perPerson, 12075);
    for (const key of ["user", "_id", "__v"]) assert.equal(key in trip, false, key);

    const versions = await TripVersion.find({ trip: trip.id }).lean();
    assert.deepEqual(versions.map((item) => [item.version, item.reason]), [[1, "created"]]);
  });

  it("rejects bad requirements with every problem listed, and fields a user must not set", async () => {
    const { client } = await signUp();

    const bad = await client.post("/api/trips", requirements({ adults: 0, budgetTotal: 100, destinationIds: ["atlantis"], interests: [] }));
    assert.equal(bad.status, 400);
    assert.equal(bad.json.error.code, "VALIDATION_ERROR");
    const fields = bad.json.error.details.map((item) => item.field);
    for (const field of ["adults", "budgetTotal", "destinationIds", "interests"]) assert.ok(fields.includes(field), field);

    const empty = await client.post("/api/trips", {});
    assert.equal(empty.status, 400);
    assert.ok(empty.json.error.details.length >= 7);

    const past = await client.post("/api/trips", requirements({ departureDate: "2020-01-01", returnDate: "2020-01-04" }));
    assert.equal(past.status, 400);
    assert.ok(past.json.error.details.some((item) => item.field === "departureDate"));

    for (const extra of [{ saved: true }, { days: [] }, { userId: "x" }, { version: 5 }]) {
      const res = await client.post("/api/trips", requirements(extra));
      assert.equal(res.status, 400, JSON.stringify(extra));
      assert.equal(res.json.error.code, "VALIDATION_ERROR");
    }
    assert.equal(await Trip.countDocuments({ title: "4-day Pokhara trip", saved: true }), 0);
  });

  it("a destination an admin has hidden cannot be planned", async () => {
    const { client } = await signUp();

    try {
      await Destination.updateOne({ slug: "pokhara" }, { status: "inactive" });
      const res = await client.post("/api/trips", requirements());

      assert.equal(res.status, 400);
      assert.match(res.json.error.details[0].message, /Unknown or unavailable destination: pokhara/);
    } finally {
      await Destination.updateOne({ slug: "pokhara" }, { status: "active" });
    }
  });

  it("a trip is private: strangers and administrators get the same 404 as for a trip that does not exist", async () => {
    const alice = await signUp();
    const bob = await signUp();
    const admin = await signUp();
    await User.updateOne({ email: admin.user.email }, { role: "admin" });

    const trip = await createTrip(alice.client);
    const url = `/api/trips/${trip.id}`;

    const missing = await alice.client.get(`/api/trips/${NO_SUCH_TRIP}`);
    assert.equal(missing.status, 404);
    assert.equal(missing.json.error.code, "TRIP_NOT_FOUND");

    for (const outsider of [bob.client, admin.client]) {
      const attempts = [
        await outsider.get(url),
        await outsider.patch(url, { baseVersion: 1, title: "Hacked title" }),
        await outsider.patch(`${url}/saved`, { saved: true }),
        await outsider.delete(url),
      ];
      for (const res of attempts) {
        assert.equal(res.status, 404);
        assert.deepEqual(res.json.error, missing.json.error);
      }
    }

    const intact = (await alice.client.get(url)).json.data;
    assert.equal(intact.title, "4-day Pokhara trip");
    assert.equal(intact.saved, false);
    assert.equal(intact.version, 1);

    assert.equal((await bob.client.get("/api/trips")).json.meta.total, 0);
    assert.equal((await admin.client.get("/api/trips")).json.meta.total, 0);
  });

  it("lists only your trips, as summaries, with filters, search, sorting and paging", async () => {
    const { client } = await signUp();
    const four = await createTrip(client); // 36,225
    const five = await createTrip(client, { returnDate: addDays(departure(), 4) }); // 5 days: 42,840

    const ids = (res) => res.json.data.map((item) => item.id);

    const all = await client.get("/api/trips");
    assert.deepEqual(ids(all), [five.id, four.id]); // newest first
    assert.deepEqual(all.json.meta, { page: 1, limit: 20, total: 2, totalPages: 1 });

    const summary = all.json.data[1];
    assert.equal("days" in summary, false);
    assert.equal(summary.costs.total, 36225);
    assert.equal(summary.durationDays, 4);
    assert.equal(summary.activityCount, 5);
    assert.equal(summary.status, "upcoming");

    assert.deepEqual(ids(await client.get("/api/trips?sort=oldest")), [four.id, five.id]);
    assert.deepEqual(ids(await client.get("/api/trips?sort=cost")), [four.id, five.id]);
    assert.deepEqual(ids(await client.get("/api/trips?sort=-cost")), [five.id, four.id]);
    assert.deepEqual(ids(await client.get("/api/trips?sort=title")), [four.id, five.id]);
    assert.deepEqual(ids(await client.get("/api/trips?sort=-title")), [five.id, four.id]);
    assert.deepEqual(ids(await client.get("/api/trips?sort=departure")).length, 2);

    assert.deepEqual(ids(await client.get("/api/trips?q=5-day")), [five.id]);
    assert.equal((await client.get("/api/trips?q=pokhara")).json.meta.total, 2); // matches the destination
    assert.equal((await client.get("/api/trips?q=zzzz")).json.meta.total, 0);

    const page = await client.get("/api/trips?sort=title&limit=1&page=2");
    assert.deepEqual(ids(page), [five.id]);
    assert.deepEqual(page.json.meta, { page: 2, limit: 1, total: 2, totalPages: 2 });

    assert.equal((await client.patch(`/api/trips/${four.id}/saved`, { saved: true })).status, 200);
    assert.deepEqual(ids(await client.get("/api/trips?saved=true")), [four.id]);
    assert.deepEqual(ids(await client.get("/api/trips?saved=false")), [five.id]);

    assert.equal((await client.get("/api/trips?bogus=1")).status, 400);
    assert.equal((await client.get("/api/trips?limit=1000")).status, 400);
  });

  it("filters by status, which follows the dates", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);
    const idsFor = async (status) => (await client.get(`/api/trips?status=${status}`)).json.data.map((item) => item.id);

    assert.deepEqual(await idsFor("upcoming"), [trip.id]);
    assert.deepEqual(await idsFor("ongoing"), []);

    const started = await client.patch(`/api/trips/${trip.id}`, { baseVersion: 1, departureDate: addDays(todayISO(), -1) });
    assert.equal(started.status, 200, JSON.stringify(started.json));
    assert.equal(started.json.data.status, "ongoing");
    assert.deepEqual(await idsFor("ongoing"), [trip.id]);
    assert.deepEqual(await idsFor("upcoming"), []);

    const finished = await client.patch(`/api/trips/${trip.id}`, { baseVersion: 2, departureDate: addDays(todayISO(), -20) });
    assert.equal(finished.json.data.status, "completed");
    assert.deepEqual(await idsFor("completed"), [trip.id]);
  });

  it("opens one trip in full", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);

    const res = await client.get(`/api/trips/${trip.id}`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.data, { ...trip, role: "owner" }); // opening a trip also says who you are on it
    assert.equal(res.json.data.days[1].slots.afternoon[0].name, "Phewa Lake boating");
  });

  it("edits details and the costs follow: a smaller group and budget", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);

    const res = await client.patch(`/api/trips/${trip.id}`, {
      baseVersion: 1,
      title: "  Lake break ",
      adults: 2,
      budgetTotal: 30000,
      notes: "Bring a hat",
    });

    assert.equal(res.status, 200, JSON.stringify(res.json));
    const edited = res.json.data;
    assert.equal(edited.title, "Lake break");
    assert.equal(edited.version, 2);
    assert.ok(edited.editedAt);
    assert.equal(edited.notes, "Bring a hat");
    assert.equal(edited.costs.total, 24150);
    assert.equal(edited.costs.remaining, 5850);
    assert.equal(edited.travelers.adults, 2);

    const versions = await TripVersion.find({ trip: trip.id }).sort({ version: 1 }).lean();
    assert.deepEqual(versions.map((item) => [item.version, item.reason]), [[1, "created"], [2, "edited"]]);
    assert.equal(versions[0].snapshot.title, "4-day Pokhara trip");
    assert.equal(versions[1].snapshot.title, "Lake break");
  });

  it("moves the trip when the departure date changes, keeping its length", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);
    const newDeparture = addDays(todayISO(), 100);

    const res = await client.patch(`/api/trips/${trip.id}`, { baseVersion: 1, departureDate: newDeparture });

    assert.equal(res.status, 200);
    assert.equal(res.json.data.departureDate, newDeparture);
    assert.equal(res.json.data.returnDate, addDays(newDeparture, 3));
    assert.equal(res.json.data.days.length, 4);
  });

  it("edits the itinerary: remove, add and re-price an activity", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);
    const boating = findItem(trip, "Phewa Lake boating");

    // Remove the boating.
    const removed = await client.patch(`/api/trips/${trip.id}`, {
      baseVersion: 1,
      days: trip.days.map((day) =>
        day.slots.afternoon.some((item) => item.id === boating.id)
          ? { id: day.id, slots: { afternoon: day.slots.afternoon.filter((item) => item.id !== boating.id) } }
          : { id: day.id }
      ),
    });
    assert.equal(removed.status, 200, JSON.stringify(removed.json));
    assert.equal(removed.json.data.costs.total, 33705);
    assert.equal(findItem(removed.json.data, "Phewa Lake boating"), undefined);

    // Add a custom activity on the arrival morning: +NPR 200 x 3 travellers.
    const added = await client.patch(`/api/trips/${trip.id}`, {
      baseVersion: 2,
      days: [
        { id: trip.days[0].id, slots: { morning: [{ name: "Local market walk", category: "culture", durationHours: 1, costPerPerson: 200 }] } },
        ...trip.days.slice(1).map((day) => ({ id: day.id })),
      ],
    });
    assert.equal(added.status, 200, JSON.stringify(added.json));
    const market = findItem(added.json.data, "Local market walk");
    assert.match(market.id, /^i-[a-f0-9]{12}$/);
    assert.equal(market.activityId, null);
    assert.equal(added.json.data.costs.total, 33705 + 630); // 600 + the 5% buffer on it (30)
    assert.equal(added.json.data.version, 3);

    // Re-price the Davis Falls activity and add a day note.
    const davis = findItem(added.json.data, "Davis Falls and Gupteshwor Cave");
    const repriced = await client.patch(`/api/trips/${trip.id}`, {
      baseVersion: 3,
      days: added.json.data.days.map((day) =>
        day.slots.morning.some((item) => item.id === davis.id)
          ? { id: day.id, notes: "Go early", slots: { morning: day.slots.morning.map((item) => (item.id === davis.id ? { ...item, costPerPerson: 500 } : item)) } }
          : { id: day.id }
      ),
    });
    assert.equal(repriced.status, 200);
    assert.equal(findItem(repriced.json.data, "Davis Falls and Gupteshwor Cave").costPerPerson, 500);
    assert.ok(repriced.json.data.days.some((day) => day.notes === "Go early"));
    assert.equal(repriced.json.data.version, 4);
  });

  it("rejects edits that do not hold together", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);
    const patch = (body) => client.patch(`/api/trips/${trip.id}`, { baseVersion: 1, ...body });

    const missingDay = await patch({ days: trip.days.slice(1).map((day) => ({ id: day.id })) });
    assert.equal(missingDay.status, 400);
    assert.equal(missingDay.json.error.details[0].field, "days");

    // An activity id that already exists elsewhere in the trip.
    const boating = findItem(trip, "Phewa Lake boating");
    const duplicate = await patch({
      days: [
        { id: trip.days[0].id, slots: { morning: [{ id: boating.id, name: "Copy", category: "nature", costPerPerson: 0 }] } },
        ...trip.days.slice(1).map((day) => ({ id: day.id })),
      ],
    });
    assert.equal(duplicate.status, 400);
    assert.equal(duplicate.json.error.code, "VALIDATION_ERROR");
    assert.ok(duplicate.json.error.details.some((item) => item.field.endsWith(".id")));

    for (const forbidden of [{ user: "x" }, { returnDate: "2030-01-01" }, { destinationIds: ["chitwan"] }, { saved: true }]) {
      assert.equal((await patch({ title: "Fine title", ...forbidden })).status, 400, JSON.stringify(forbidden));
    }
    assert.equal((await client.patch(`/api/trips/${trip.id}`, { title: "Fine title" })).status, 400); // no baseVersion
    assert.equal((await client.patch(`/api/trips/${trip.id}`, { baseVersion: 1 })).status, 400); // no change

    const unchanged = (await client.get(`/api/trips/${trip.id}`)).json.data;
    assert.equal(unchanged.version, 1);
    assert.equal(unchanged.title, "4-day Pokhara trip");
  });

  it("an out-of-date edit gets a 409 with the current version; an edit that changes nothing is not a new version", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);

    const first = await client.patch(`/api/trips/${trip.id}`, { baseVersion: 1, title: "First change" });
    assert.equal(first.json.data.version, 2);

    const stale = await client.patch(`/api/trips/${trip.id}`, { baseVersion: 1, title: "Second change" });
    assert.equal(stale.status, 409);
    assert.equal(stale.json.error.code, "VERSION_CONFLICT");
    assert.deepEqual(stale.json.error.details, { currentVersion: 2 });
    assert.equal((await client.get(`/api/trips/${trip.id}`)).json.data.title, "First change");

    const same = await client.patch(`/api/trips/${trip.id}`, { baseVersion: 2, title: "First change" });
    assert.equal(same.status, 200);
    assert.equal(same.json.data.version, 2);
    assert.equal(await TripVersion.countDocuments({ trip: trip.id }), 2);
  });

  it("two edits at the same moment: exactly one wins", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);

    const [a, b] = await Promise.all([
      client.patch(`/api/trips/${trip.id}`, { baseVersion: 1, title: "Tab one wins" }),
      client.patch(`/api/trips/${trip.id}`, { baseVersion: 1, title: "Tab two wins" }),
    ]);

    assert.deepEqual([a.status, b.status].sort(), [200, 409]);
    const stored = await Trip.findById(trip.id).lean();
    assert.equal(stored.version, 2);
    assert.equal(await TripVersion.countDocuments({ trip: trip.id }), 2);
  });

  it("saves and unsaves, without touching the plan or its version", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);

    const saved = await client.patch(`/api/trips/${trip.id}/saved`, { saved: true });
    assert.equal(saved.status, 200);
    assert.equal(saved.json.data.saved, true);
    assert.equal(saved.json.data.version, 1);

    assert.equal((await client.patch(`/api/trips/${trip.id}/saved`, { saved: true })).json.data.saved, true); // repeating is fine
    assert.equal((await client.patch(`/api/trips/${trip.id}/saved`, { saved: false })).json.data.saved, false);
    assert.equal((await client.patch(`/api/trips/${trip.id}/saved`, { saved: "yes" })).status, 400);

    const stored = await Trip.findById(trip.id).lean();
    assert.equal(stored.version, 1);
    assert.equal(stored.editedAt, undefined);
  });

  it("deletes a trip and its history; deleting again is a 404", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);
    await client.patch(`/api/trips/${trip.id}`, { baseVersion: 1, title: "Soon gone" });
    assert.equal(await TripVersion.countDocuments({ trip: trip.id }), 2);

    const res = await client.delete(`/api/trips/${trip.id}`);
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.data, { deleted: true, id: trip.id });

    assert.equal((await client.get(`/api/trips/${trip.id}`)).status, 404);
    assert.equal((await client.delete(`/api/trips/${trip.id}`)).status, 404);
    assert.equal(await Trip.countDocuments({ _id: trip.id }), 0);
    assert.equal(await TripVersion.countDocuments({ trip: trip.id }), 0);
    assert.equal((await client.get("/api/trips")).json.meta.total, 0);
  });

  it("a user cannot go past the trip limit", async () => {
    const { client, user } = await signUp();
    const plan = generateTrip(loadSeedCatalog(), validInput(), { today: TODAY });
    const data = planToTripData(user.id, plan);

    await Trip.insertMany(Array.from({ length: MAX_TRIPS_PER_USER }, () => ({ ...data })));

    const res = await client.post("/api/trips", requirements());
    assert.equal(res.status, 409);
    assert.equal(res.json.error.code, "TRIP_LIMIT_REACHED");
    assert.equal(await Trip.countDocuments({ user: user.id }), MAX_TRIPS_PER_USER);
  });

  it("limits how fast trips can be created", async () => {
    const limited = await listen(
      createApp({ rateLimit: HIGH, authLimits: { register: HIGH, login: HIGH, tripCreate: { limit: 2 } } })
    );

    try {
      const client = new TestClient(`http://127.0.0.1:${limited.address().port}`, ORIGIN);
      const signedUp = await client.post("/api/auth/register", {
        fullName: "Fast Creator",
        email: `fast${++counter}@example.com`,
        phone: "9841234567",
        password: PASSWORD,
      });
      assert.equal(signedUp.status, 201);

      assert.equal((await client.post("/api/trips", requirements())).status, 201);
      assert.equal((await client.post("/api/trips", requirements())).status, 201);

      const blocked = await client.post("/api/trips", requirements());
      assert.equal(blocked.status, 429);
      assert.equal(blocked.json.error.code, "RATE_LIMITED");
    } finally {
      limited.close();
    }
  });
});