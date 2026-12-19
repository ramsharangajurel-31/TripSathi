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

describe("personal suggestions", () => {
  let server;
  let base;

  async function signUp() {
    const client = new TestClient(base, env.clientOrigins[0]);
    const res = await client.post("/api/auth/register", {
      fullName: "Test Person",
      email: `reco${++counter}@example.com`,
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
    assert.equal((await guest.get("/api/users/recommendations")).status, 401);
    assert.equal((await guest.request("PUT", "/api/users/recommendations/hidden/pokhara")).status, 401);
  });

  it("returns ranked suggestions with reasons that follow the saved interests", async () => {
    const client = await signUp();
    const plain = await client.get("/api/users/recommendations");
    assert.equal(plain.status, 200, JSON.stringify(plain.json));
    assert.equal(plain.json.data.personalized, false);

    const saved = await client.patch("/api/users/profile", { travelPreferences: { interests: ["wildlife"], intensity: "easy" } });
    assert.equal(saved.status, 200, JSON.stringify(saved.json));

    const res = await client.get("/api/users/recommendations");
    assert.equal(res.json.data.personalized, true);
    assert.ok(res.json.data.items.length > 0);
    const top = res.json.data.items[0];
    assert.ok(top.reasons.some((reason) => reason.type === "interest" && reason.interests.includes("wildlife")));
    assert.ok(res.json.data.items.every((item) => typeof item.slug === "string"));
  });

  it("hides one place, keeps it hidden, shows all again, and ignores repeats", async () => {
    const client = await signUp();
    const first = (await client.get("/api/users/recommendations")).json.data.items[0].slug;

    const hidden = await client.request("PUT", `/api/users/recommendations/hidden/${first}`);
    assert.deepEqual(hidden.json.data.hidden, [first]);
    await client.request("PUT", `/api/users/recommendations/hidden/${first}`);

    const after = await client.get("/api/users/recommendations");
    assert.deepEqual(after.json.data.hidden, [first]);
    assert.ok(!after.json.data.items.some((item) => item.slug === first));

    const none = await client.request("DELETE", "/api/users/recommendations/hidden");
    assert.deepEqual(none.json.data.hidden, []);
    assert.ok((await client.get("/api/users/recommendations")).json.data.items.some((item) => item.slug === first));
  });

  it("refuses an unknown or badly written place", async () => {
    const client = await signUp();
    assert.equal((await client.request("PUT", "/api/users/recommendations/hidden/not-a-place")).status, 404);
    assert.equal((await client.request("PUT", "/api/users/recommendations/hidden/Bad%20Slug!")).status, 400);
  });

  it("keeps one person's hidden places away from another", async () => {
    const a = await signUp();
    const b = await signUp();
    const slug = (await a.get("/api/users/recommendations")).json.data.items[0].slug;
    await a.request("PUT", `/api/users/recommendations/hidden/${slug}`);
    assert.deepEqual((await b.get("/api/users/recommendations")).json.data.hidden, []);
  });

  it("puts the hidden places in the data export and never in the profile", async () => {
    const client = await signUp();
    const slug = (await client.get("/api/users/recommendations")).json.data.items[0].slug;
    await client.request("PUT", `/api/users/recommendations/hidden/${slug}`);

    const exported = await client.get("/api/users/me/export");
    assert.deepEqual(exported.json.data.hiddenSuggestions, [slug]);
    const profile = await client.get("/api/users/profile");
    assert.equal("hiddenDestinations" in profile.json.data.user, false);
  });

  it("lets the user switch the assistant setting", async () => {
    const client = await signUp();
    assert.equal((await client.get("/api/users/profile")).json.data.user.aiPersonalization, true);
    const off = await client.patch("/api/users/profile", { aiPersonalization: false });
    assert.equal(off.json.data.user.aiPersonalization, false);
    assert.equal((await client.patch("/api/users/profile", { aiPersonalization: "yes" })).status, 400);
  });
});
