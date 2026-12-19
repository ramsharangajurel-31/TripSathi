import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { AuditLog, RefreshToken, User } = await import("../src/models/index.js");
const { ensureAdmin } = await import("../src/services/adminAccount.service.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { TestClient, listen } = await import("./support/client.js");

const PASSWORD = "Test@12345";
const BCRYPT = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
const ORIGIN = env.clientOrigins[0];
const HIGH = { limit: 100000 };

describe("admin analytics, system card and export (Phase 15)", () => {
  let server;
  let base;

  const newClient = () => new TestClient(base, ORIGIN);

  async function signUp(fullName, email) {
    const client = newClient();
    const res = await client.post("/api/auth/register", { fullName, email, phone: "9841234567", password: PASSWORD });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return client;
  }

  const makeAdmin = (email) => User.updateOne({ email }, { role: "admin" });

  before(async () => {
    await connectTestDatabase();
    await clearCollections(User, RefreshToken, AuditLog);

    server = await listen(
      createApp({
        rateLimit: HIGH,
        authLimits: { register: HIGH, login: HIGH, refresh: HIGH, credentials: HIGH },
      })
    );
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    server?.close();
    await clearCollections(User, RefreshToken, AuditLog);
    await disconnectDatabase();
  });

  // One administrator for the whole file: registering the same address again would be refused.
  let admin;
  async function adminClient() {
    if (!admin) {
      admin = await signUp("Report Admin", "reportadmin@example.com");
      await makeAdmin("reportadmin@example.com");
    }
    return admin;
  }

  it("system, ai-usage, audit export and data-quality are administrator-only", async () => {
    const traveler = await signUp("Report Traveler", "reporttraveler@example.com");
    const admin = await adminClient();

    for (const path of ["/api/admin/system", "/api/admin/ai-usage", "/api/admin/audit-log/export.csv", "/api/admin/data-quality"]) {
      assert.equal((await newClient().get(path)).status, 401, path);
      assert.equal((await traveler.get(path)).status, 403, path);
      assert.equal((await admin.get(path)).status, 200, path);
    }
  });

  it("the system card reports a connected database and counts, with no secrets", async () => {
    const admin = await adminClient();
    const res = await admin.get("/api/admin/system");
    assert.equal(res.json.data.database, "connected");
    assert.equal(typeof res.json.data.counters.requests, "number");
    assert.ok(res.json.data.counters.requests >= 1);
    const text = JSON.stringify(res.json);
    assert.equal(text.includes(env.auth.accessSecret), false);
  });

  it("exports the change history as CSV with the same filters, and rejects unknown ones", async () => {
    const admin = await adminClient();
    await AuditLog.create({ actorName: "Report Admin", actorEmail: "reportadmin@example.com", action: "create", entity: "destination", label: "=cmd|x", entityId: "z" });

    const res = await admin.get("/api/admin/audit-log/export.csv?entity=destination");
    assert.equal(res.status, 200);
    assert.match(res.headers["content-type"], /text\/csv/);
    assert.match(res.headers["content-disposition"], /attachment; filename="tripsathi-change-history-\d{4}-\d{2}-\d{2}\.csv"/);
    assert.ok(res.text.startsWith("\uFEFFWhen (UTC)"));
    assert.ok(res.text.includes("'=cmd|x"));

    const none = await admin.get("/api/admin/audit-log/export.csv?entity=user");
    assert.equal(none.text.trim().split("\r\n").length, 1); // header only

    assert.equal((await admin.get("/api/admin/audit-log/export.csv?page=2")).status, 400);
    assert.equal((await admin.get("/api/admin/audit-log/export.csv?entity=nonsense")).status, 400);
  });

  it("the data-quality report lists near-duplicates (an empty catalog gives empty lists)", async () => {
    const admin = await adminClient();
    const res = await admin.get("/api/admin/data-quality");
    assert.deepEqual(Object.keys(res.json.data.nearDuplicates).sort(), ["activities", "attractions", "destinations"]);
  });
});
