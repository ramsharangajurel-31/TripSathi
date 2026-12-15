import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, Attraction, Destination, RefreshToken, User } = await import("../src/models/index.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

let counter = 0;

describe("favourite destinations", () => {
  let server;
  let base;

  async function signUp() {
    const client = new TestClient(base, env.clientOrigins[0]);
    const res = await client.post("/api/auth/register", {
      fullName: "Test Person",
      email: `fav${++counter}@example.com`,
      phone: "9841234567",
      password: "Test@12345",
    });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return client;
  }

  before(async () => {
    await connectTestDatabase();
    await clearCollections(User, RefreshToken);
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
    await clearCollections(User, RefreshToken, Activity, Attraction, Destination);
    await disconnectDatabase();
  });

  it("needs a signed-in user", async () => {
    const guest = new TestClient(base, env.clientOrigins[0]);
    assert.equal((await guest.get("/api/users/favorites")).status, 401);
  });

  it("adds, lists and removes, and adding twice keeps one copy", async () => {
    const client = await signUp();

    assert.deepEqual((await client.get("/api/users/favorites")).json.data.slugs, []);

    const first = await client.request("PUT", "/api/users/favorites/pokhara");
    assert.equal(first.status, 200, JSON.stringify(first.json));
    await client.request("PUT", "/api/users/favorites/pokhara");
    const second = await client.request("PUT", "/api/users/favorites/chitwan");
    assert.deepEqual(second.json.data.slugs, ["pokhara", "chitwan"]);

    const removed = await client.request("DELETE", "/api/users/favorites/pokhara");
    assert.deepEqual(removed.json.data.slugs, ["chitwan"]);
    assert.deepEqual((await client.get("/api/users/favorites")).json.data.slugs, ["chitwan"]);
  });

  it("refuses a place that does not exist or is hidden, and a badly formed name", async () => {
    const client = await signUp();
    assert.equal((await client.request("PUT", "/api/users/favorites/nowhere-land")).status, 404);
    assert.equal((await client.request("PUT", "/api/users/favorites/bad_name!")).status, 400);

    await Destination.updateOne({ slug: "chitwan" }, { status: "inactive" });
    assert.equal((await client.request("PUT", "/api/users/favorites/chitwan")).status, 404);
    await Destination.updateOne({ slug: "chitwan" }, { status: "active" });
  });

  it("keeps each person's list private and out of the profile", async () => {
    const a = await signUp();
    const b = await signUp();
    await a.request("PUT", "/api/users/favorites/pokhara");

    assert.deepEqual((await b.get("/api/users/favorites")).json.data.slugs, []);
    const me = await a.get("/api/auth/me");
    assert.equal("favoriteDestinations" in me.json.data.user, false);
  });
});
