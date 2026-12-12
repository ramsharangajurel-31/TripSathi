import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Destination } = await import("../src/models/index.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

describe("the public map places API", () => {
  let server;
  let client;
  const HIGH = { limit: 100000 };

  before(async () => {
    await connectTestDatabase();
    await seedTestCatalog();
    server = await listen(createApp({ rateLimit: HIGH }));
    client = new TestClient(`http://127.0.0.1:${server.address().port}`, env.clientOrigins[0]);
  });

  after(async () => {
    server?.close();
    await clearCollections(Destination);
    await disconnectDatabase();
  });

  it("lists active destinations with a point, without signing in", async () => {
    const response = await client.get("/api/maps/places");
    assert.equal(response.status, 200);

    const places = response.json.data;
    assert.ok(Array.isArray(places));
    for (const place of places) {
      assert.ok(Number.isFinite(place.latitude) && Number.isFinite(place.longitude));
      assert.deepEqual(Object.keys(place).sort(), ["latitude", "longitude", "name", "province", "slug", "tagline"]);
    }
  });

  it("leaves out hidden destinations", async () => {
    const first = await Destination.findOne({ status: "active" });
    first.status = "inactive";
    await first.save();

    const response = await client.get("/api/maps/places");
    assert.ok(!response.json.data.some((place) => place.slug === first.slug));

    first.status = "active";
    await first.save();
  });
});
