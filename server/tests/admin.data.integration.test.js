import assert from "node:assert/strict";
import fs from "node:fs";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, Attraction, AuditLog, Destination, ProtectedArea, RefreshToken, RouteLeg, User } = await import(
  "../src/models/index.js"
);
const { buildProtectedAreas } = await import("../scripts/lib/protectedAreas.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

const ORIGIN = env.clientOrigins[0];
const HIGH = { limit: 100000 };
const NO_SUCH_ID = "0".repeat(24);
const read = (name) => fs.readFileSync(new URL(`../data/seed/${name}`, import.meta.url), "utf8");

describe("admin: park fees, route legs, change history and data quality", () => {
  let server;
  let base;
  let counter = 0;
  let admin;
  let adminUser;

  const newClient = () => new TestClient(base, ORIGIN);

  async function signUp(label) {
    const client = newClient();
    const res = await client.post("/api/auth/register", {
      fullName: label,
      email: `data${Date.now()}${++counter}@example.com`,
      phone: "9841234567",
      password: "Test@12345",
    });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return { client, user: res.json.data.user };
  }

  const wipe = () => clearCollections(User, RefreshToken, Destination, Attraction, Activity, ProtectedArea, RouteLeg, AuditLog);

  before(async () => {
    await connectTestDatabase();
    await wipe();
    await seedTestCatalog();

    const links = JSON.parse(read("protected-area-links.json")).links;
    await ProtectedArea.create(buildProtectedAreas(read("protected-area-fees.csv"), links).records);

    server = await listen(
      createApp({ rateLimit: HIGH, authLimits: { register: HIGH, login: HIGH, refresh: HIGH, credentials: HIGH, tripCreate: HIGH } })
    );
    base = `http://127.0.0.1:${server.address().port}`;

    ({ client: admin, user: adminUser } = await signUp("Audit Admin"));
    await User.updateOne({ _id: adminUser.id }, { role: "admin" });
  });

  after(async () => {
    server?.close();
    await wipe();
    await disconnectDatabase();
  });

  it("refuses visitors and travelers on every new route", async () => {
    const { client: traveler } = await signUp("Plain Traveler");
    const routes = [
      ["GET", "/api/admin/audit-log"],
      ["GET", "/api/admin/data-quality"],
      ["GET", "/api/admin/protected-areas"],
      ["PATCH", `/api/admin/protected-areas/${NO_SUCH_ID}`],
      ["GET", "/api/admin/route-legs"],
      ["POST", "/api/admin/route-legs"],
      ["PATCH", `/api/admin/route-legs/${NO_SUCH_ID}`],
      ["DELETE", `/api/admin/route-legs/${NO_SUCH_ID}`],
    ];
    for (const [method, path] of routes) {
      const body = method === "GET" || method === "DELETE" ? undefined : {};
      assert.equal((await newClient().request(method, path, { body })).status, 401, `${method} ${path} visitor`);
      assert.equal((await traveler.request(method, path, { body })).status, 403, `${method} ${path} traveler`);
    }
  });

  it("lists park fees and marks one verified, recording the day and who did it", async () => {
    const list = await admin.get("/api/admin/protected-areas?q=chitwan");
    assert.equal(list.status, 200, JSON.stringify(list.json));
    const chitwan = list.json.data[0];
    assert.equal(chitwan.slug, "chitwan-national-park");
    assert.equal(chitwan.verificationStatus, "estimated");

    // "verified" with the default sample source is refused
    const refused = await admin.patch(`/api/admin/protected-areas/${chitwan.id}`, { verificationStatus: "verified", dataSource: { name: "TripSathi sample estimate" } });
    assert.equal(refused.status, 400, JSON.stringify(refused.json));

    const done = await admin.patch(`/api/admin/protected-areas/${chitwan.id}`, {
      verificationStatus: "verified",
      dataSource: { name: "DNPWC counter, Bhrikutimandap", url: "https://example.org/fees" },
      fees: { nepali: 150 },
    });
    assert.equal(done.status, 200, JSON.stringify(done.json));
    assert.equal(done.json.data.verificationStatus, "verified");
    assert.ok(done.json.data.lastVerifiedAt);
    assert.deepEqual(done.json.data.fees, { nepali: 150, saarc: 1000, foreigner: 2000 }); // other fees kept

    const history = await admin.get("/api/admin/audit-log?entity=protected-area");
    assert.equal(history.status, 200);
    const line = history.json.data[0];
    assert.equal(line.action, "verify");
    assert.equal(line.actorEmail, adminUser.email);
    assert.equal(line.label, "Chitwan National Park");
    assert.ok(line.changes.some((item) => item.field === "verificationStatus" && item.to === "verified"));
  });

  it("changes a fee for one nationality and writes the before and after", async () => {
    const [area] = (await admin.get("/api/admin/protected-areas?q=sagarmatha")).json.data;
    const res = await admin.patch(`/api/admin/protected-areas/${area.id}`, { fees: { foreigner: 3390 } });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.data.fees.foreigner, 3390);

    const [line] = (await admin.get(`/api/admin/audit-log?entityId=${area.id}`)).json.data;
    assert.equal(line.action, "update");
    assert.deepEqual(line.changes.filter((item) => item.field === "fees.foreigner"), [{ field: "fees.foreigner", from: "3000", to: "3390" }]);
  });

  it("refuses a park linked to a destination that does not exist", async () => {
    const [area] = (await admin.get("/api/admin/protected-areas?q=banke")).json.data;
    const res = await admin.patch(`/api/admin/protected-areas/${area.id}`, { destinations: ["atlantis"] });
    assert.equal(res.status, 400);
    assert.match(res.json.error.message, /atlantis/);
  });

  it("creates, edits and deletes a route leg, and records each step", async () => {
    // Given in any order, stored in alphabetical order
    const created = await admin.post("/api/admin/route-legs", { from: "pokhara", to: "chitwan", mode: "road", distanceKm: 168 });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    const leg = created.json.data;
    assert.deepEqual([leg.from, leg.to, leg.method, leg.verificationStatus], ["chitwan", "pokhara", "manual", "estimated"]);

    const again = await admin.post("/api/admin/route-legs", { from: "chitwan", to: "pokhara", mode: "road", distanceKm: 170 });
    assert.equal(again.status, 409);

    const missing = await admin.post("/api/admin/route-legs", { from: "pokhara", to: "atlantis", mode: "road", distanceKm: 10 });
    assert.equal(missing.status, 400);

    const flightNoFare = await admin.post("/api/admin/route-legs", { from: "pokhara", to: "chitwan", mode: "flight", distanceKm: 0 });
    assert.equal(flightNoFare.status, 400);

    const edited = await admin.patch(`/api/admin/route-legs/${leg.id}`, { distanceKm: 172, confidence: "medium" });
    assert.equal(edited.status, 200, JSON.stringify(edited.json));
    assert.equal(edited.json.data.distanceKm, 172);

    assert.equal((await admin.patch(`/api/admin/route-legs/${leg.id}`, { from: "x" })).status, 400); // the pair never changes

    assert.equal((await admin.delete(`/api/admin/route-legs/${leg.id}`)).status, 200);
    assert.equal((await admin.get(`/api/admin/route-legs/${leg.id}`)).status, 404);

    const actions = (await admin.get(`/api/admin/audit-log?entityId=${leg.id}`)).json.data.map((item) => item.action).sort();
    assert.deepEqual(actions, ["create", "delete", "update"]);
  });

  it("records catalog changes and user changes too", async () => {
    const edit = await admin.patch("/api/admin/destinations/pokhara", { tagline: "The lake city, changed by a test" });
    assert.equal(edit.status, 200, JSON.stringify(edit.json));

    const { user: other } = await signUp("Someone Else");
    assert.equal((await admin.patch(`/api/admin/users/${other.id}/status`, { status: "inactive" })).status, 200);

    const history = (await admin.get("/api/admin/audit-log?limit=50")).json.data;
    const destination = history.find((item) => item.entity === "destination");
    assert.equal(destination.label, "Pokhara");
    assert.ok(destination.changes.some((item) => item.field === "tagline" && /changed by a test/.test(item.to)));
    const status = history.find((item) => item.action === "status");
    assert.equal(status.entity, "user");
    assert.deepEqual(status.changes, [{ field: "status", from: "active", to: "inactive" }]);
  });

  it("does not record an edit that changed nothing, and never stores a password hash", async () => {
    const before = await AuditLog.countDocuments();
    const same = await admin.patch("/api/admin/destinations/pokhara", { tagline: "The lake city, changed by a test" });
    assert.equal(same.status, 200);
    assert.equal(await AuditLog.countDocuments(), before);

    const everything = JSON.stringify(await AuditLog.find().lean());
    assert.ok(!/passwordHash|\$2[aby]\$/.test(everything));
  });

  it("has no way to change or remove the history", async () => {
    const [line] = (await admin.get("/api/admin/audit-log")).json.data;
    for (const method of ["PATCH", "PUT", "DELETE", "POST"]) {
      const res = await admin.request(method, `/api/admin/audit-log/${line.id}`, { body: method === "DELETE" ? undefined : {} });
      assert.equal(res.status, 404, method);
    }
    assert.equal((await admin.request("POST", "/api/admin/audit-log", { body: {} })).status, 404);
  });

  it("filters the history by entity, action and actor", async () => {
    const onlyUsers = (await admin.get("/api/admin/audit-log?entity=user")).json.data;
    assert.ok(onlyUsers.length > 0 && onlyUsers.every((item) => item.entity === "user"));
    const byActor = (await admin.get(`/api/admin/audit-log?actor=${adminUser.id}`)).json;
    assert.ok(byActor.data.length > 0);
    assert.equal((await admin.get("/api/admin/audit-log?entity=nonsense")).status, 400);
  });

  it("reports data quality", async () => {
    const res = await admin.get("/api/admin/data-quality");
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const { collections, gaps } = res.json.data;
    assert.equal(collections.protectedAreas.total, 20);
    assert.equal(collections.protectedAreas.verified, 1); // Chitwan, verified above
    assert.equal(collections.destinations.verified, 0);
    assert.ok(collections.destinations.total > 0);
    assert.equal(typeof gaps.destinationsWithoutCoordinates, "number");
    assert.ok(Array.isArray(gaps.destinationsWithoutRoadLegList));
  });
});
