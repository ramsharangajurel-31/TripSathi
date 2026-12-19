import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, Attraction, AuditLog, Destination, RefreshToken, RiskProfile, Trip, TripVersion, User } = await import("../src/models/index.js");
const { loadCatalog } = await import("../src/services/planner/catalogLoader.js");
const { addDays, todayISO } = await import("../src/services/planner/dates.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

const ORIGIN = env.clientOrigins[0];
const HIGH = { limit: 100000 };

const departure = () => addDays(todayISO(), 60);
const requirements = (overrides = {}) => ({
  startingLocation: "Kathmandu",
  destinationIds: ["pokhara"],
  departureDate: departure(),
  returnDate: addDays(departure(), 3),
  adults: 2,
  children: 0,
  budgetTotal: 90000,
  budgetCategory: "standard",
  interests: ["nature", "adventure"],
  preferences: { accommodation: "hotel", transport: "tourist-bus", intensity: "moderate", pace: "balanced" },
  ...overrides,
});

describe("risk and feasibility against a real database", () => {
  let server;
  let user;
  let admin;
  let profileId;
  let counter = 0;

  async function signUp(label) {
    const client = new TestClient(`http://127.0.0.1:${server.address().port}`, ORIGIN);
    const res = await client.post("/api/auth/register", {
      fullName: label,
      email: `risk${Date.now()}${++counter}@example.com`,
      phone: "9841234567",
      password: "Test@12345",
    });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return { client, id: res.json.data.user.id };
  }

  const wipe = () => clearCollections(User, RefreshToken, Trip, TripVersion, Destination, Attraction, Activity, RiskProfile, AuditLog);

  before(async () => {
    await connectTestDatabase();
    await wipe();
    await seedTestCatalog();
    await RiskProfile.create({
      destination: "pokhara",
      closedMonths: [],
      hazards: [{ type: "monsoon-road", months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], severity: "high", note: "Test hazard in every month." }],
      permits: [{ name: "Test permit", restricted: false, note: "Arrange before travel." }],
    });

    server = await listen(
      createApp({ rateLimit: HIGH, authLimits: { register: HIGH, login: HIGH, refresh: HIGH, credentials: HIGH, planning: HIGH, tripCreate: HIGH } })
    );
    user = (await signUp("Risk Traveller")).client;
    const adminSignup = await signUp("Risk Admin");
    admin = adminSignup.client;
    await User.updateOne({ _id: adminSignup.id }, { role: "admin" });
  });

  after(async () => {
    server?.close();
    await wipe();
    await disconnectDatabase();
  });

  it("loads active profiles into the catalog and leaves hidden ones out", async () => {
    await RiskProfile.create({ destination: "chitwan", status: "inactive", hazards: [], permits: [] });
    const catalog = await loadCatalog();
    assert.ok(catalog.getRiskProfile("pokhara"));
    assert.equal(catalog.getRiskProfile("chitwan"), null);
  });

  it("the preview includes a feasibility report with the hazard and permit", async () => {
    const res = await new TestClient(`http://127.0.0.1:${server.address().port}`, ORIGIN).post("/api/plan/preview", requirements());
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const { feasibility } = res.json.data;
    assert.ok(feasibility.classification);
    assert.ok(feasibility.items.some((item) => item.code === "HAZARD_MONSOON_ROAD"));
    assert.equal(feasibility.permits[0].name, "Test permit");
    assert.match(feasibility.disclaimer, /not live advisories/);
  });

  it("a saved trip has its own feasibility report, and a bad priority is a 400", async () => {
    const created = await user.post("/api/trips", requirements());
    assert.equal(created.status, 201, JSON.stringify(created.json));

    const ok = await user.get(`/api/trips/${created.json.data.id}/feasibility?priority=comfort`);
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.ok(ok.json.data.riskClass);

    const bad = await user.get(`/api/trips/${created.json.data.id}/feasibility?priority=nope`);
    assert.equal(bad.status, 400);
  });

  it("feasibility needs sign-in", async () => {
    const res = await new TestClient(`http://127.0.0.1:${server.address().port}`, ORIGIN).get("/api/trips/abc/feasibility");
    assert.equal(res.status, 401);
  });

  it("admins list, read and verify a profile, and the change is in the history", async () => {
    const list = await admin.get("/api/admin/risk-profiles");
    assert.equal(list.status, 200, JSON.stringify(list.json));
    profileId = list.json.data.find((item) => item.destination === "pokhara").id;

    // "verified" with the default sample source is refused
    const refused = await admin.patch(`/api/admin/risk-profiles/${profileId}`, {
      verificationStatus: "verified",
      dataSource: { name: "TripSathi sample estimate" },
    });
    assert.equal(refused.status, 400, JSON.stringify(refused.json));

    const edit = await admin.patch(`/api/admin/risk-profiles/${profileId}`, {
      closedMonths: [1],
      closedNote: "test closure",
      dataSource: { name: "Test source" },
      verificationStatus: "verified",
    });
    assert.equal(edit.status, 200, JSON.stringify(edit.json));
    assert.equal(edit.json.data.verificationStatus, "verified");

    const history = await admin.get("/api/admin/audit-log?entity=risk-profile");
    assert.equal(history.status, 200);
    assert.ok(history.json.data.length >= 1);
  });

  it("a closed month makes the saved trip infeasible (uses the closure set in the previous test)", async () => {
    const january = `${Number(todayISO().slice(0, 4)) + 1}-01-10`;
    const trip = await user.post("/api/trips", requirements({ departureDate: january, returnDate: addDays(january, 2) }));
    assert.equal(trip.status, 201, JSON.stringify(trip.json));

    const report = await user.get(`/api/trips/${trip.json.data.id}/feasibility`);
    assert.equal(report.status, 200, JSON.stringify(report.json));
    assert.equal(report.json.data.classification, "infeasible");
    assert.ok(report.json.data.items.some((item) => item.code === "CLOSED_IN_SEASON" && item.hard));
  });

  it("travellers cannot use the admin risk routes", async () => {
    const res = await user.get("/api/admin/risk-profiles");
    assert.equal(res.status, 403);
  });
});
