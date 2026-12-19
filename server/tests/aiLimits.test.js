import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import express from "express";

process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { AI_LIMITS, aiKey, createAuthLimiters } = await import("../src/middleware/authRateLimiters.js");
const { optionalAuth } = await import("../src/middleware/auth.js");
const { listen, request } = await import("./helpers.js");

// A tiny app with the real limiters. A header stands in for "signed in", and
// X-Forwarded-For stands in for different visitors' IP addresses.
function buildApp() {
  const limiters = createAuthLimiters({
    aiChat: { visitor: 2, user: 3 },
    aiExtract: { visitor: 1, user: 2 },
  });
  const app = express();
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    const id = req.headers["x-test-user"];
    if (id) req.user = { id: String(id) };
    next();
  });
  app.post("/chat", limiters.aiChat, (req, res) => res.json({ ok: true }));
  app.post("/extract", limiters.aiExtract, (req, res) => res.json({ ok: true }));
  return app;
}

describe("AI limits", () => {
  let server;
  const call = (path, { ip = "203.0.113.1", user } = {}) =>
    request(server, {
      method: "POST",
      path,
      headers: { "x-forwarded-for": ip, ...(user ? { "x-test-user": user } : {}) },
    });

  before(async () => {
    server = await listen(buildApp());
  });
  after(() => server?.close());

  it("uses the agreed allowances", () => {
    assert.deepEqual({ ...AI_LIMITS.chat }, { visitor: 10, user: 60 });
    assert.deepEqual({ ...AI_LIMITS.extract }, { visitor: 5, user: 30 });
  });

  it("stops a visitor after the visitor allowance, and suggests signing in", async () => {
    const ip = "203.0.113.10";
    assert.equal((await call("/chat", { ip })).status, 200);
    assert.equal((await call("/chat", { ip })).status, 200);
    const blocked = await call("/chat", { ip });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.json.error.code, "RATE_LIMITED");
    assert.match(blocked.json.error.message, /Sign in/);
  });

  it("counts visitors separately by IP address", async () => {
    const first = "203.0.113.20";
    await call("/chat", { ip: first });
    await call("/chat", { ip: first });
    assert.equal((await call("/chat", { ip: first })).status, 429);
    assert.equal((await call("/chat", { ip: "203.0.113.21" })).status, 200);
  });

  it("gives a signed-in user a larger allowance, counted per account", async () => {
    const ip = "203.0.113.30";
    for (let i = 0; i < 3; i += 1) assert.equal((await call("/chat", { ip, user: "aaa" })).status, 200);
    const blocked = await call("/chat", { ip, user: "aaa" });
    assert.equal(blocked.status, 429);
    assert.doesNotMatch(blocked.json.error.message, /Sign in/);

    // Another account on the same connection is not affected.
    assert.equal((await call("/chat", { ip, user: "bbb" })).status, 200);
  });

  it("does not let a used-up visitor block a signed-in user on the same connection", async () => {
    const ip = "203.0.113.40";
    await call("/chat", { ip });
    await call("/chat", { ip });
    assert.equal((await call("/chat", { ip })).status, 429);
    assert.equal((await call("/chat", { ip, user: "ccc" })).status, 200);
  });

  it("counts the chat and 'describe your trip' separately", async () => {
    const ip = "203.0.113.50";
    await call("/chat", { ip });
    await call("/chat", { ip });
    assert.equal((await call("/chat", { ip })).status, 429);
    assert.equal((await call("/extract", { ip })).status, 200);
    assert.equal((await call("/extract", { ip })).status, 429);
  });

  it("keys requests by account or by IP address", () => {
    assert.equal(aiKey({ user: { id: "abc" }, ip: "203.0.113.1" }), "user:abc");
    assert.match(aiKey({ ip: "203.0.113.1" }), /^ip:203\.0\.113\.1$/);
    // Addresses in the same IPv6 block share one key, so one person cannot use a million addresses.
    assert.equal(aiKey({ ip: "2001:db8:1:2::1" }), aiKey({ ip: "2001:db8:1:2::ffff" }));
  });
});

describe("optionalAuth", () => {
  const run = (cookies) =>
    new Promise((resolve) => {
      const req = { cookies };
      optionalAuth(req, {}, (error) => resolve({ req, error }));
    });

  it("lets a visitor through with no user", async () => {
    const { req, error } = await run({});
    assert.equal(error, undefined);
    assert.equal(req.user, undefined);
  });

  it("treats a bad or forged cookie as a visitor instead of refusing the request", async () => {
    const { req, error } = await run({ ts_access: "not-a-real-token" });
    assert.equal(error, undefined);
    assert.equal(req.user, undefined);
  });
});
