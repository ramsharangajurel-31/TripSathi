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

describe("browsing the catalog: facets, filters and nearby places", () => {
  let server;
  let client;
  const HIGH = { limit: 100000 };

  before(async () => {
    await connectTestDatabase();
    await seedTestCatalog();

    await Destination.updateOne({ slug: "pokhara" }, { district: "Kaski", category: "Lake & water" });
    await Destination.updateOne({ slug: "bandipur" }, { district: "Tanahun", category: "Heritage & culture" });

    server = await listen(createApp({ rateLimit: HIGH }));
    client = new TestClient(`http://127.0.0.1:${server.address().port}`, env.clientOrigins[0]);
  });

  after(async () => {
    server?.close();
    await clearCollections(Destination);
    await disconnectDatabase();
  });

  it("facets list all seven provinces, with districts and categories that have places", async () => {
    const response = await client.get("/api/destinations/facets");
    assert.equal(response.status, 200);

    const { total, provinces, categories } = response.json.data;
    assert.equal(provinces.length, 7);
    assert.ok(total >= 10);

    const gandaki = provinces.find((item) => item.name === "Gandaki Province");
    assert.ok(gandaki.count >= 2);
    assert.ok(gandaki.districts.some((item) => item.name === "Kaski" && item.count === 1));
    assert.ok(categories.some((item) => item.name === "Lake & water"));
  });

  it("filters by district and category, and rejects an unknown category", async () => {
    const byDistrict = await client.get("/api/destinations?district=kaski");
    assert.deepEqual(byDistrict.json.data.map((item) => item.slug), ["pokhara"]);

    const byCategory = await client.get(`/api/destinations?category=${encodeURIComponent("Heritage & culture")}`);
    assert.deepEqual(byCategory.json.data.map((item) => item.slug), ["bandipur"]);

    const bad = await client.get("/api/destinations?category=Nope");
    assert.equal(bad.status, 400);
  });

  it("finds a destination by its district name in the search", async () => {
    const response = await client.get("/api/destinations?q=tanahun");
    assert.deepEqual(response.json.data.map((item) => item.slug), ["bandipur"]);
  });

  it("a destination carries the point to draw it on a map", async () => {
    const response = await client.get("/api/destinations/pokhara");
    assert.equal(response.status, 200);
    assert.ok(Number.isFinite(response.json.data.point.latitude));
    assert.ok(Number.isFinite(response.json.data.point.longitude));
    assert.ok(response.json.data.counts.attractions >= 1);
  });

  it("lists nearby destinations nearest first, within the distance asked", async () => {
    const response = await client.get("/api/destinations/pokhara/nearby?limit=3");
    assert.equal(response.status, 200);

    const nearby = response.json.data;
    assert.ok(nearby.length >= 1 && nearby.length <= 3);
    assert.ok(nearby.every((item) => item.slug !== "pokhara"));
    assert.deepEqual(
      nearby.map((item) => item.distanceKm),
      [...nearby.map((item) => item.distanceKm)].sort((a, b) => a - b)
    );

    assert.ok(nearby.every((item) => Number.isFinite(item.latitude) && Number.isFinite(item.longitude)));

    const close = await client.get("/api/destinations/pokhara/nearby?maxKm=1");
    assert.deepEqual(close.json.data, []);

    const missing = await client.get("/api/destinations/nowhere/nearby");
    assert.equal(missing.status, 404);
  });
});
