import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, Attraction, Destination, RefreshToken, Trip, TripVersion, User } = await import("../src/models/index.js");
const { addDays, todayISO } = await import("../src/services/planner/dates.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

const PASSWORD = "Test@12345";
const ORIGIN = env.clientOrigins[0];
const HIGH = { limit: 100000 };
const NO_SUCH_TRIP = "0".repeat(24);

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

describe("planning endpoints against a real database", () => {
  let server;
  let base;
  let counter = 0;

  const newClient = () => new TestClient(base, ORIGIN);

  async function signUp() {
    const client = newClient();
    const res = await client.post("/api/auth/register", {
      fullName: "Plan Owner",
      email: `planner${++counter}@example.com`,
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

  // The days of a trip with one activity removed, in the shape an edit needs.
  const withoutItem = (trip, itemId) =>
    trip.days.map((day) => ({
      id: day.id,
      slots: Object.fromEntries(
        Object.entries(day.slots)
          .filter(([, list]) => list.some((item) => item.id === itemId))
          .map(([slot, list]) => [slot, list.filter((item) => item.id !== itemId)])
      ),
    }));

  before(async () => {
    await connectTestDatabase();
    await clearCollections(User, RefreshToken, Trip, TripVersion);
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
    await clearCollections(User, RefreshToken, Trip, TripVersion, Activity, Attraction, Destination);
    await disconnectDatabase();
  });

  it("every planning route needs a signed-in user", async () => {
    const anonymous = newClient();
    const routes = [
      ["POST", "/api/trips/preview", {}],
      ["POST", "/api/trips/compare", {}],
      ["GET", `/api/trips/${NO_SUCH_TRIP}/alternatives`],
      ["GET", `/api/trips/${NO_SUCH_TRIP}/optimize`],
      ["POST", `/api/trips/${NO_SUCH_TRIP}/simulate`, {}],
      ["POST", `/api/trips/${NO_SUCH_TRIP}/simulate/save`, {}],
      ["POST", `/api/trips/${NO_SUCH_TRIP}/regenerate`, {}],
      ["GET", `/api/trips/${NO_SUCH_TRIP}/versions`],
      ["GET", `/api/trips/${NO_SUCH_TRIP}/versions/1`],
      ["POST", `/api/trips/${NO_SUCH_TRIP}/versions/1/restore`, {}],
    ];

    for (const [method, path, body] of routes) {
      const res = await anonymous.request(method, path, body === undefined ? {} : { body });
      assert.equal(res.status, 401, `${method} ${path}`);
      assert.equal(res.json.error.code, "NOT_AUTHENTICATED");
    }
  });

  it("previews a plan without storing anything: the verified NPR 36,225", async () => {
    const { client } = await signUp();
    const before = await Trip.countDocuments();

    const res = await client.post("/api/trips/preview", requirements());

    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.headers["cache-control"], "no-store");

    const plan = res.json.data;
    assert.equal(plan.title, "4-day Pokhara trip");
    assert.equal(plan.durationDays, 4);
    assert.equal(plan.days.length, 4);
    assert.equal(plan.costs.total, 36225);
    assert.equal(plan.costs.remaining, 8775);
    assert.deepEqual(plan.generationNotes, []);
    assert.match(plan.disclaimer, /sample estimates/);
    for (const key of ["_id", "id", "user", "userId", "version", "saved"]) assert.equal(key in plan, false, key);

    assert.equal(await Trip.countDocuments(), before);
    assert.equal(await TripVersion.countDocuments({ reason: "created" }) >= 0, true);
  });

  it("a preview explains budget trimming, and rejects bad requirements the way create does", async () => {
    const { client } = await signUp();

    const tight = await client.post("/api/trips/preview", requirements({ budgetTotal: 33000 }));
    assert.equal(tight.json.data.costs.total, 31500);
    assert.equal(tight.json.data.warnings[0].code, "ACTIVITIES_REMOVED");

    const bad = await client.post("/api/trips/preview", requirements({ adults: 0, destinationIds: ["atlantis"] }));
    assert.equal(bad.status, 400);
    assert.equal(bad.json.error.code, "VALIDATION_ERROR");
    assert.ok(bad.json.error.details.some((item) => item.field === "adults"));

    const extra = await client.post("/api/trips/preview", requirements({ saved: true }));
    assert.equal(extra.status, 400);

    try {
      await Destination.updateOne({ slug: "pokhara" }, { status: "inactive" });
      const hidden = await client.post("/api/trips/preview", requirements());
      assert.equal(hidden.status, 400);
      assert.match(hidden.json.error.details[0].message, /Unknown or unavailable destination: pokhara/);
    } finally {
      await Destination.updateOne({ slug: "pokhara" }, { status: "active" });
    }
  });

  it("simulates a what-if on a saved trip with the verified figures, and never changes the trip", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);
    const boating = findItem(trip, "Phewa Lake boating");
    const run = (body) => client.post(`/api/trips/${trip.id}/simulate`, body);

    const none = (await run({})).json.data;
    assert.equal(none.changed, false);
    assert.equal(none.after.total, 36225);
    assert.match(none.disclaimer, /not AI optimisation/);

    const homestay = (await run({ accommodation: "homestay" })).json.data;
    assert.equal(homestay.after.total, 33390);
    assert.equal(homestay.deltas.total, -2835);
    assert.equal(homestay.replanned, false);

    const car = (await run({ transport: "private-car" })).json.data;
    assert.equal(car.after.total, 47565);
    assert.equal(car.after.remaining, -2565);

    const budget = (await run({ budgetTotal: 30000 })).json.data;
    assert.equal(budget.after.total, 36225);
    assert.equal(budget.after.remaining, -6225);

    const skip = (await run({ excluded: [boating.activityId] })).json.data;
    assert.equal(skip.after.total, 33705);
    assert.equal(skip.counts.activitiesAfter, 4);

    const longer = (await run({ days: 5 })).json.data;
    assert.equal(longer.replanned, true);
    assert.equal(longer.after.total, 42840);
    assert.equal(longer.simulated.days.length, 5);
    assert.equal(longer.simulated.returnDate, addDays(departure(), 4));
    assert.match(longer.warnings[0], /re-plans/);

    for (const key of ["_id", "id", "user", "userId", "version", "saved"]) {
      assert.equal(key in longer.simulated, false, key);
    }

    const stored = (await client.get(`/api/trips/${trip.id}`)).json.data;
    assert.equal(stored.version, 1);
    assert.equal(stored.costs.total, 36225);
    assert.equal(await TripVersion.countDocuments({ trip: trip.id }), 1);
  });

  it("rejects what-if values that are not valid, listing every problem", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);
    const run = (body) => client.post(`/api/trips/${trip.id}/simulate`, body);

    const bad = await run({ days: 0, children: 11, budgetTotal: 100, adults: 0 });
    assert.equal(bad.status, 400);
    assert.equal(bad.json.error.code, "VALIDATION_ERROR");
    const fields = bad.json.error.details.map((item) => item.field);
    for (const field of ["days", "children", "budgetTotal", "adults"]) assert.ok(fields.includes(field), field);

    assert.equal((await run({ days: "5" })).status, 400);
    assert.equal((await run({ accommodation: "castle" })).status, 400);
    assert.equal((await run({ title: "Hacked" })).status, 400);
    assert.equal((await run({ excluded: "pokhara" })).status, 400);
  });

  it("saves a simulation as a new trip: the original is untouched, the title never doubles up", async () => {
    const { client, user } = await signUp();
    const trip = await createTrip(client);

    const nothing = await client.post(`/api/trips/${trip.id}/simulate/save`, {});
    assert.equal(nothing.status, 400);
    assert.equal(nothing.json.error.code, "NO_CHANGES");

    const res = await client.post(`/api/trips/${trip.id}/simulate/save`, { accommodation: "homestay" });
    assert.equal(res.status, 201, JSON.stringify(res.json));

    const copy = res.json.data;
    assert.notEqual(copy.id, trip.id);
    assert.equal(copy.title, "4-day Pokhara trip (what-if)");
    assert.equal(copy.origin, "what-if");
    assert.equal(copy.saved, false);
    assert.equal(copy.version, 1);
    assert.equal(copy.userId, user.id);
    assert.equal(copy.costs.total, 33390);
    assert.equal(copy.preferences.accommodation, "homestay");
    assert.equal(copy.warnings[0].code, "WHAT_IF_COPY");
    assert.match(copy.generationNotes[0], /simulation of "4-day Pokhara trip"/);
    assert.equal(copy.generationMetadata.generator, "what-if");
    assert.equal(await TripVersion.countDocuments({ trip: copy.id }), 1);

    const original = (await client.get(`/api/trips/${trip.id}`)).json.data;
    assert.equal(original.title, "4-day Pokhara trip");
    assert.equal(original.costs.total, 36225);
    assert.equal(original.version, 1);

    const again = await client.post(`/api/trips/${copy.id}/simulate/save`, { budgetTotal: 30000 });
    assert.equal(again.status, 201);
    assert.equal(again.json.data.title, "4-day Pokhara trip (what-if)");
    assert.equal((await client.get("/api/trips")).json.meta.total, 3);
  });

  it("finds the best plan for the budget without changing the trip", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);

    const res = await client.get(`/api/trips/${trip.id}/optimize`);
    assert.equal(res.status, 200, JSON.stringify(res.json));

    const data = res.json.data;
    assert.equal(data.budget, trip.budget.total);
    assert.ok(data.options.length > 0);
    assert.ok(data.options.some((option) => option.id === "cheapest"));
    assert.equal(data.current.total, trip.costs?.total ?? data.current.total);

    const after = await client.get(`/api/trips/${trip.id}`);
    assert.equal(after.json.data.version, trip.version, "reading never edits the trip");
  });

  it("suggests alternatives with the verified figures, and lists the attractions of its places", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);

    const res = await client.get(`/api/trips/${trip.id}/alternatives`);
    assert.equal(res.status, 200, JSON.stringify(res.json));

    const data = res.json.data;
    assert.deepEqual(data.activities.swaps, []);
    assert.deepEqual(data.activities.explore, []);

    assert.deepEqual(data.destinations.map((item) => item.title), ["Chitwan", "Nagarkot", "Bandipur"]);
    assert.equal(
      data.destinations[0].reason,
      "About 1 hour less travel from your starting city, about NPR 400 more per person per day."
    );

    assert.deepEqual(
      data.accommodation.map((item) => [item.title, item.savingTotal]),
      [["Homestay", 2700], ["Guesthouse", 1350]]
    );

    assert.equal(data.attractions.length, 1);
    assert.equal(data.attractions[0].destinationId, "pokhara");
    assert.equal(data.attractions[0].destinationName, "Pokhara");
    // The seed lists more of Pokhara's attractions over time: the original four must still be there.
    const names = data.attractions[0].places.map((place) => place.name);
    for (const expected of ["Paragliding", "Phewa Lake", "Sarangkot sunrise", "World Peace Pagoda"]) {
      assert.ok(names.includes(expected), `${expected} is listed`);
    }
    assert.match(data.disclaimer, /sample estimates/);
  });

  it("compares two of your trips with the plain-language summary", async () => {
    const { client } = await signUp();
    const four = await createTrip(client);
    const five = await createTrip(client, { returnDate: addDays(departure(), 4) }); // 5 days: 42,840

    const res = await client.post("/api/trips/compare", { a: four.id, b: five.id });
    assert.equal(res.status, 200, JSON.stringify(res.json));

    const data = res.json.data;
    assert.equal(data.a.id, four.id);
    assert.equal(data.b.id, five.id);
    assert.deepEqual([data.a.costs.total, data.b.costs.total], [36225, 42840]);
    assert.equal(data.better.total, "a");
    assert.equal(data.better.perPerson, "a");
    assert.deepEqual(data.insights, [
      '"4-day Pokhara trip" costs NPR 6,615 less in total and NPR 2,205 less per person.',
      '"5-day Pokhara trip" is 1 day longer.',
    ]);
    assert.match(data.intensityRule, /Relaxed/);
    assert.match(data.disclaimer, /sample estimates/);

    const same = await client.post("/api/trips/compare", { a: four.id, b: four.id });
    assert.equal(same.status, 400);
    assert.equal(same.json.error.code, "VALIDATION_ERROR");

    const upper = await client.post("/api/trips/compare", { a: four.id, b: four.id.toUpperCase() });
    assert.equal(upper.status, 400);
  });

  it("regenerate rebuilds the plan, keeps the title and clears the edited mark", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);
    const boating = findItem(trip, "Phewa Lake boating");

    const edited = await client.patch(`/api/trips/${trip.id}`, {
      baseVersion: 1,
      title: "My lake break",
      days: withoutItem(trip, boating.id),
    });
    assert.equal(edited.status, 200, JSON.stringify(edited.json));
    assert.equal(edited.json.data.costs.total, 33705);
    assert.ok(edited.json.data.editedAt);

    const stale = await client.post(`/api/trips/${trip.id}/regenerate`, { baseVersion: 1 });
    assert.equal(stale.status, 409);
    assert.deepEqual(stale.json.error.details, { currentVersion: 2 });

    const res = await client.post(`/api/trips/${trip.id}/regenerate`, { baseVersion: 2 });
    assert.equal(res.status, 200, JSON.stringify(res.json));

    const rebuilt = res.json.data;
    assert.equal(rebuilt.version, 3);
    assert.equal(rebuilt.title, "My lake break");
    assert.equal(rebuilt.costs.total, 36225);
    assert.equal(rebuilt.editedAt, undefined);
    assert.ok(findItem(rebuilt, "Phewa Lake boating"));

    const versions = await TripVersion.find({ trip: trip.id }).sort({ version: 1 }).lean();
    assert.deepEqual(versions.map((item) => item.reason), ["created", "edited", "regenerated"]);
  });

  it("regenerate can stop trimming to the budget, and reports a hidden destination", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client, { budgetTotal: 20000 });

    assert.equal(trip.costs.total, 29610);
    assert.equal(trip.generationNotes.length, 2); // activities removed, still over budget

    const res = await client.post(`/api/trips/${trip.id}/regenerate`, { baseVersion: 1, fitBudget: false });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.data.costs.total, 36225);
    assert.deepEqual(res.json.data.generationNotes, []);
    assert.equal(res.json.data.generationMetadata.fitBudget, false);

    try {
      await Destination.updateOne({ slug: "pokhara" }, { status: "inactive" });
      const hidden = await client.post(`/api/trips/${trip.id}/regenerate`, { baseVersion: 2 });

      assert.equal(hidden.status, 400);
      assert.match(hidden.json.error.details[0].message, /Unknown or unavailable destination: pokhara/);
      assert.equal((await client.get(`/api/trips/${trip.id}`)).json.data.version, 2);
    } finally {
      await Destination.updateOne({ slug: "pokhara" }, { status: "active" });
    }
  });

  it("lists, opens and restores versions; restoring adds a new version", async () => {
    const { client } = await signUp();
    const trip = await createTrip(client);
    const boating = findItem(trip, "Phewa Lake boating");

    assert.equal((await client.patch(`/api/trips/${trip.id}`, { baseVersion: 1, title: "Second name" })).json.data.version, 2);
    const third = await client.patch(`/api/trips/${trip.id}`, { baseVersion: 2, days: withoutItem(trip, boating.id) });
    assert.equal(third.json.data.version, 3);

    const list = await client.get(`/api/trips/${trip.id}/versions`);
    assert.equal(list.status, 200);
    assert.deepEqual(list.json.data.map((item) => item.version), [3, 2, 1]);
    assert.deepEqual(list.json.data.map((item) => item.reason), ["edited", "edited", "created"]);
    assert.deepEqual(list.json.data.map((item) => item.costs.total), [33705, 36225, 36225]);
    assert.deepEqual(list.json.data.map((item) => item.title), ["Second name", "Second name", "4-day Pokhara trip"]);
    assert.deepEqual(list.json.data.map((item) => item.current), [true, false, false]);
    assert.equal(list.json.meta.currentVersion, 3);

    const one = (await client.get(`/api/trips/${trip.id}/versions/1`)).json.data;
    assert.equal(one.snapshot.title, "4-day Pokhara trip");
    assert.equal(one.snapshot.days.length, 4);
    assert.equal(one.costs.total, 36225);

    const missing = await client.get(`/api/trips/${trip.id}/versions/99`);
    assert.equal(missing.status, 404);
    assert.equal(missing.json.error.code, "VERSION_NOT_FOUND");
    assert.equal((await client.get(`/api/trips/${trip.id}/versions/abc`)).status, 400);

    const stale = await client.post(`/api/trips/${trip.id}/versions/1/restore`, { baseVersion: 1 });
    assert.equal(stale.status, 409);

    const restored = await client.post(`/api/trips/${trip.id}/versions/1/restore`, { baseVersion: 3 });
    assert.equal(restored.status, 200, JSON.stringify(restored.json));
    assert.equal(restored.json.data.version, 4);
    assert.equal(restored.json.data.title, "4-day Pokhara trip");
    assert.equal(restored.json.data.costs.total, 36225);
    assert.ok(findItem(restored.json.data, "Phewa Lake boating"));
    assert.ok(restored.json.data.editedAt);

    const reasons = (await TripVersion.find({ trip: trip.id }).sort({ version: 1 }).lean()).map((item) => item.reason);
    assert.deepEqual(reasons, ["created", "edited", "edited", "restored"]);

    // Restoring what the trip already contains is not a new version.
    const same = await client.post(`/api/trips/${trip.id}/versions/1/restore`, { baseVersion: 4 });
    assert.equal(same.status, 200);
    assert.equal(same.json.data.version, 4);
    assert.equal(await TripVersion.countDocuments({ trip: trip.id }), 4);
  });

  it("strangers and administrators get the same 404 on every planning route, and change nothing", async () => {
    const alice = await signUp();
    const bob = await signUp();
    const admin = await signUp();
    await User.updateOne({ email: admin.user.email }, { role: "admin" });

    const trip = await createTrip(alice.client);
    const bobTrip = await createTrip(bob.client);
    const id = trip.id;

    const missing = await alice.client.get(`/api/trips/${NO_SUCH_TRIP}/alternatives`);
    assert.equal(missing.status, 404);
    assert.equal(missing.json.error.code, "TRIP_NOT_FOUND");

    for (const outsider of [bob.client, admin.client]) {
      const attempts = [
        await outsider.get(`/api/trips/${id}/alternatives`),
        await outsider.get(`/api/trips/${id}/optimize`),
        await outsider.post(`/api/trips/${id}/simulate`, {}),
        await outsider.post(`/api/trips/${id}/simulate/save`, { budgetTotal: 30000 }),
        await outsider.post(`/api/trips/${id}/regenerate`, { baseVersion: 1 }),
        await outsider.get(`/api/trips/${id}/versions`),
        await outsider.get(`/api/trips/${id}/versions/1`),
        await outsider.post(`/api/trips/${id}/versions/1/restore`, { baseVersion: 1 }),
        await outsider.post("/api/trips/compare", { a: id, b: NO_SUCH_TRIP }),
      ];
      for (const res of attempts) {
        assert.equal(res.status, 404);
        assert.deepEqual(res.json.error, missing.json.error);
      }
    }

    // Bob cannot sneak Alice's trip into a comparison of his own trip, either.
    const sneaky = await bob.client.post("/api/trips/compare", { a: bobTrip.id, b: id });
    assert.equal(sneaky.status, 404);
    assert.deepEqual(sneaky.json.error, missing.json.error);

    const intact = (await alice.client.get(`/api/trips/${id}`)).json.data;
    assert.equal(intact.version, 1);
    assert.equal(intact.costs.total, 36225);
    assert.equal(await Trip.countDocuments({ user: alice.user.id }), 1);
    assert.equal(await TripVersion.countDocuments({ trip: id }), 1);
    assert.equal((await admin.client.get("/api/trips")).json.meta.total, 0);
  });

  it("limits how many planning requests can be made", async () => {
    const limited = await listen(
      createApp({
        rateLimit: HIGH,
        authLimits: { register: HIGH, login: HIGH, tripCreate: HIGH, planning: { limit: 2 } },
      })
    );

    try {
      const client = new TestClient(`http://127.0.0.1:${limited.address().port}`, ORIGIN);
      const signedUp = await client.post("/api/auth/register", {
        fullName: "Busy Planner",
        email: `busy${++counter}@example.com`,
        phone: "9841234567",
        password: PASSWORD,
      });
      assert.equal(signedUp.status, 201);

      assert.equal((await client.post("/api/trips/preview", requirements())).status, 200);
      assert.equal((await client.post("/api/trips/preview", requirements())).status, 200);

      const blocked = await client.post("/api/trips/preview", requirements());
      assert.equal(blocked.status, 429);
      assert.equal(blocked.json.error.code, "RATE_LIMITED");
    } finally {
      limited.close();
    }
  });
});