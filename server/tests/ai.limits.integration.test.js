import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";
// A fake key: the model call below is replaced, so nothing is ever sent or paid for.
process.env.AI_PROVIDER = "openai";
process.env.AI_API_KEY = "test-key-not-real";
process.env.AI_BASE_URL = "https://ai.example.test/v1";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, Attraction, Destination, RefreshToken, User } = await import("../src/models/index.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

const realFetch = globalThis.fetch;
let counter = 0;

describe("AI limits with real sign-in", () => {
  let server;
  let base;

  const question = { messages: [{ role: "user", content: "Where in October?" }] };

  async function signUp() {
    const client = new TestClient(base, env.clientOrigins[0]);
    const res = await client.post("/api/auth/register", {
      fullName: "Test Person",
      email: `ailimit${++counter}@example.com`,
      phone: "9841234567",
      password: "Test@12345",
    });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return client;
  }

  before(async () => {
    globalThis.fetch = async (url, options) => {
      if (String(url).startsWith("https://ai.example.test/")) {
        return new Response(JSON.stringify({ choices: [{ message: { content: "Pokhara is lovely in October." } }] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return realFetch(url, options);
    };
    await connectTestDatabase();
    await clearCollections(User, RefreshToken, Activity, Attraction, Destination);
    await seedTestCatalog();
    server = await listen(
      createApp({
        rateLimit: { limit: 100000 },
        authLimits: {
          register: { limit: 100000 },
          login: { limit: 100000 },
          refresh: { limit: 100000 },
          aiChat: { visitor: 1, user: 3 },
        },
      })
    );
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    globalThis.fetch = realFetch;
    server?.close();
    await clearCollections(User, RefreshToken, Activity, Attraction, Destination);
    await disconnectDatabase();
  });

  it("gives a visitor one question, then asks them to sign in", async () => {
    const visitor = new TestClient(base, env.clientOrigins[0]);
    assert.equal((await visitor.post("/api/ai/chat", question)).status, 200);
    const blocked = await visitor.post("/api/ai/chat", question);
    assert.equal(blocked.status, 429);
    assert.match(blocked.json.error.message, /Sign in/);
  });

  it("gives a signed-in user more, even when the visitor on the same connection is used up", async () => {
    const user = await signUp();
    for (let i = 0; i < 3; i += 1) {
      const res = await user.post("/api/ai/chat", question);
      assert.equal(res.status, 200, `question ${i + 1}: ${JSON.stringify(res.json)}`);
    }
    assert.equal((await user.post("/api/ai/chat", question)).status, 429);
  });

  it("counts each account on its own", async () => {
    const first = await signUp();
    const second = await signUp();
    for (let i = 0; i < 3; i += 1) await first.post("/api/ai/chat", question);
    assert.equal((await first.post("/api/ai/chat", question)).status, 429);
    assert.equal((await second.post("/api/ai/chat", question)).status, 200);
  });

  it("treats a broken session cookie as a visitor, not an error", async () => {
    const odd = new TestClient(base, env.clientOrigins[0]);
    const res = await odd.request("POST", "/api/ai/chat", {
      body: question,
      headers: { Cookie: "ts_access=garbage" },
    });
    assert.notEqual(res.status, 401);
  });
});
