import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Destination, RefreshToken, User } = await import("../src/models/index.js");
const { clearRouteCache } = await import("../src/services/maps/routing.service.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

const PASSWORD = "Test@12345";
const ORIGIN = env.clientOrigins[0];
const HIGH = { limit: 100000 };
const realFetch = globalThis.fetch;

// A pretend OSRM: 200 km, 6 hours, a three-point line ([longitude, latitude]).
function installFakeRouting({ fail = false } = {}) {
  const calls = [];

  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    calls.push(url);
    if (fail) return { ok: false, status: 500, json: async () => ({}) };

    const [a, b] = decodeURIComponent(url.pathname.split("/").pop()).split(";");
    return {
      ok: true,
      status: 200,
      json: async () => ({
        routes: [{ distance: 200_400, duration: 21_600, geometry: { coordinates: [a.split(",").map(Number), [84.5, 28], b.split(",").map(Number)] } }],
      }),
    };
  };
  return calls;
}

describe("the route API against a real database", () => {
  let server;
  let base;
  let traveler;

  const newClient = () => new TestClient(base, ORIGIN);
  const route = (stops) => traveler.get(`/api/maps/route?stops=${stops}`);

  before(async () => {
    await connectTestDatabase();
    await clearCollections(User, RefreshToken);
    await seedTestCatalog();

    server = await listen(
      createApp({ rateLimit: HIGH, authLimits: { register: HIGH, login: HIGH, refresh: HIGH, credentials: HIGH } })
    );
    base = `http://127.0.0.1:${server.address().port}`;

    traveler = newClient();
    const res = await traveler.post("/api/auth/register", {
      fullName: "Map Reader",
      email: "maps@example.com",
      phone: "9841234567",
      password: PASSWORD,
    });
    assert.equal(res.status, 201, JSON.stringify(res.json));
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    clearRouteCache();
  });

  after(async () => {
    globalThis.fetch = realFetch;
    server?.close();
    await clearCollections(User, RefreshToken, Destination);
    await disconnectDatabase();
  });

  it("needs a signed-in user, and rejects bad input and unknown or hidden places without calling the service", async () => {
    const calls = installFakeRouting();

    assert.equal((await newClient().get("/api/maps/route?stops=pokhara")).status, 401);
    assert.equal((await traveler.get("/api/maps/route")).status, 400);
    assert.equal((await route("pokhara,pokhara")).status, 400);

    const unknown = await route("pokhara,atlantis");
    assert.equal(unknown.status, 404);
    assert.equal(unknown.json.error.code, "DESTINATION_NOT_FOUND");

    await Destination.updateOne({ slug: "ilam" }, { status: "inactive" });
    assert.equal((await route("pokhara,ilam")).status, 404);
    await Destination.updateOne({ slug: "ilam" }, { status: "active" });

    assert.equal(calls.length, 0);
  });

  it("gives the stops with their coordinates, one road leg per pair, and caches the legs", async () => {
    const calls = installFakeRouting();

    const res = await route("kathmandu,pokhara,chitwan");
    assert.equal(res.status, 200, JSON.stringify(res.json));

    const { stops, legs } = res.json.data;
    assert.deepEqual(stops.map((stop) => stop.slug), ["kathmandu", "pokhara", "chitwan"]);
    assert.equal(stops[1].latitude, 28.2096);
    assert.equal(stops[1].name, "Pokhara");

    assert.equal(legs.length, 2);
    assert.deepEqual([legs[0].from, legs[0].to], ["kathmandu", "pokhara"]);
    assert.equal(legs[0].source, "osrm");
    assert.equal(legs[0].distanceKm, 200.4);
    assert.equal(legs[0].durationMinutes, 360);
    // [latitude, longitude] for the map, starting at the first stop.
    assert.deepEqual(legs[0].geometry[0], [27.7172, 85.324]);
    assert.deepEqual(legs[0].geometry[1], [28, 84.5]);
    assert.equal(legs[0].geometry.length, 3);

    assert.equal(calls.length, 2);
    assert.match(String(calls[0]), /router\.project-osrm\.org/);

    assert.equal((await route("kathmandu,pokhara,chitwan")).status, 200);
    assert.equal(calls.length, 2, "the legs come from the cache");

    // A new combination re-uses a leg it already knows.
    await route("kathmandu,pokhara,lumbini");
    assert.equal(calls.length, 3);
  });

  it("a single place has a stop and no legs", async () => {
    const calls = installFakeRouting();

    const res = await route("pokhara");
    assert.equal(res.status, 200);
    assert.equal(res.json.data.stops.length, 1);
    assert.deepEqual(res.json.data.legs, []);
    assert.equal(calls.length, 0);
  });

  it("falls back to a straight line, honestly labelled, when the routing service fails", async () => {
    installFakeRouting({ fail: true });

    const res = await route("kathmandu,pokhara");
    assert.equal(res.status, 200);

    const [leg] = res.json.data.legs;
    assert.equal(leg.source, "straight");
    assert.equal(leg.durationMinutes, null);
    assert.equal(leg.geometry.length, 2);
    assert.ok(leg.distanceKm > 135 && leg.distanceKm < 150, String(leg.distanceKm));
  });
});
