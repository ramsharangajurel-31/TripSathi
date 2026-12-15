import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, Attraction, Destination } = await import("../src/models/index.js");
const { resetSampleCache } = await import("../src/services/sampleTrips.service.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");
const { addDays, todayISO } = await import("../src/services/planner/dates.js");

describe("the public example trips API", () => {
  let server;
  let client;

  before(async () => {
    await connectTestDatabase();
    await seedTestCatalog();
    resetSampleCache();
    server = await listen(createApp({ rateLimit: { limit: 100000 } }));
    client = new TestClient(`http://127.0.0.1:${server.address().port}`, env.clientOrigins[0]);
  });

  after(async () => {
    server?.close();
    resetSampleCache();
    await clearCollections(Activity, Attraction, Destination);
    await disconnectDatabase();
  });

  it("gives the planned examples without signing in, with the verified Pokhara total", async () => {
    const response = await client.get("/api/samples");
    assert.equal(response.status, 200);

    const { trips, disclaimer } = response.json.data;
    assert.ok(typeof disclaimer === "string" && disclaimer.length > 0);
    assert.ok(trips.length >= 1);

    const pokhara = trips.find((trip) => trip.id === "pokhara-4-days");
    assert.equal(pokhara.total, 36225);
    assert.equal(pokhara.days.length, 4);
  });

  it("leaves out an example whose destination an administrator has hidden", async () => {
    await Destination.updateOne({ slug: "chitwan" }, { status: "inactive" });
    resetSampleCache();

    const response = await client.get("/api/samples");
    assert.equal(response.status, 200);
    assert.ok(!response.json.data.trips.some((trip) => trip.id === "chitwan-3-days"));

    await Destination.updateOne({ slug: "chitwan" }, { status: "active" });
    resetSampleCache();
  });

  it("plans a trip without signing in, from a listed place and from a position", async () => {
    const departure = addDays(todayISO(), 60);
    const body = (startingLocation) => ({
      startingLocation,
      destinationIds: ["pokhara"],
      departureDate: departure,
      returnDate: addDays(departure, 2),
      adults: 2,
      children: 0,
      budgetTotal: 40000,
      budgetCategory: "standard",
      interests: ["nature"],
    });

    const fromCity = await client.post("/api/plan/preview", body("Kathmandu"));
    assert.equal(fromCity.status, 200, JSON.stringify(fromCity.json));
    assert.equal(fromCity.json.data.days.length, 3);

    // A position near Kathmandu but well outside the city: the road to it is added to the cost.
    const fromPosition = await client.post("/api/plan/preview", body("geo:27.9000,85.2000"));
    assert.equal(fromPosition.status, 200, JSON.stringify(fromPosition.json));
    assert.equal(fromPosition.json.data.startingLocation, "geo:27.9000,85.2000");
    assert.match(fromPosition.json.data.days[0].transport.label, /Your location/);

    const abroad = await client.post("/api/plan/preview", body("geo:28.6000,77.2000"));
    assert.equal(abroad.status, 400, JSON.stringify(abroad.json));
  });
});
