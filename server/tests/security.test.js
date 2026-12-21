import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { errorHandler } = await import("../src/middleware/errorHandler.js");
const { TestClient, listen } = await import("./support/client.js");
const { listRoutes, mounts, realMountCount } = await import("./support/routeInventory.js");

// Every route that may be called WITHOUT signing in. Anything not listed here
// must answer 401 when there is no login cookie. To make a new route public,
// add it here on purpose, and say why in the commit.
const PUBLIC_ROUTES = new Set([
  // sign-in flow
  "POST /api/auth/register",
  "POST /api/auth/login",
  "POST /api/auth/refresh",
  "POST /api/auth/logout",
  "POST /api/auth/forgot-password",
  "POST /api/auth/reset-password",
  "POST /api/auth/verify-email",
  // visitors may use the planner preview and the AI assistant (with lower limits)
  "GET /api/ai/status",
  "POST /api/ai/extract",
  "POST /api/ai/chat",
  "POST /api/plan/preview",
  // a read-only shared trip, by its secret link
  "GET /api/shared/:token",
  // the public catalog
  "GET /api/destinations",
  "GET /api/destinations/search",
  "GET /api/destinations/facets",
  "GET /api/destinations/:id/nearby",
  "GET /api/destinations/:id",
  "GET /api/festivals",
  "GET /api/attractions",
  "GET /api/attractions/:id",
  "GET /api/activities",
  "GET /api/activities/:id",
  "GET /api/maps/places",
  "GET /api/maps/attractions",
  "GET /api/samples",
  "GET /api/weather/current",
]);

const HIGH = { limit: 100000 };
const concretePath = (path) => path.replace(/:[A-Za-z]+/g, "x");

describe("route inventory", () => {
  it("covers every router that src/routes/index.js mounts", () => {
    assert.equal(mounts().length, realMountCount(), "a router was added to routes/index.js: add it to tests/support/routeInventory.js");
  });

  it("has no stale entries in the public list", () => {
    const real = new Set(listRoutes().map((route) => `${route.method} ${route.path}`));
    for (const entry of PUBLIC_ROUTES) assert.ok(real.has(entry), `public route no longer exists: ${entry}`);
  });
});

describe("security checks that need no database", () => {
  let server;
  let base;
  const client = () => new TestClient(base, env.clientOrigins[0]);

  before(async () => {
    server = await listen(createApp({ rateLimit: HIGH, authLimits: { register: HIGH, login: HIGH, refresh: HIGH, credentials: HIGH } }));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server?.close());

  it("every route that is not public refuses a request with no login cookie (401)", async () => {
    const protectedRoutes = listRoutes().filter((route) => !PUBLIC_ROUTES.has(`${route.method} ${route.path}`));
    assert.ok(protectedRoutes.length > 80, "the sweep should cover most of the API");

    const failures = [];
    for (const route of protectedRoutes) {
      const res = await client().request(route.method, concretePath(route.path), route.method === "GET" || route.method === "DELETE" ? {} : { body: {} });
      if (res.status !== 401) failures.push(`${route.method} ${route.path} -> ${res.status}`);
    }
    assert.deepEqual(failures, []);
  });

  it("refuses another website's origin before any route runs", async () => {
    const evil = new TestClient(base, "https://evil.example");
    for (const [method, path] of [["POST", "/api/auth/login"], ["GET", "/api/trips"], ["DELETE", "/api/trips/x"]]) {
      const res = await evil.request(method, path, { body: method === "POST" ? { email: "a@b.co", password: "x" } : undefined });
      assert.equal(res.status, 403, `${method} ${path}`);
      assert.equal(res.json.error.code, "CORS_ORIGIN_NOT_ALLOWED");
      assert.equal(res.headers["access-control-allow-origin"], undefined);
    }
  });

  it("answers an allowed origin with credentials and no wildcard", async () => {
    const res = await client().get("/api/trips");
    assert.equal(res.status, 401);
    assert.equal(res.headers["access-control-allow-origin"], env.clientOrigins[0]);
    assert.equal(res.headers["access-control-allow-credentials"], "true");
  });

  it("sends security headers, hides the framework and tags each request", async () => {
    const res = await client().get("/api/trips");
    assert.equal(res.headers["x-content-type-options"], "nosniff");
    assert.equal(res.headers["x-powered-by"], undefined);
    assert.ok(res.headers["strict-transport-security"]);
    assert.ok(res.headers["x-frame-options"] || /frame-ancestors/.test(res.headers["content-security-policy"] ?? ""));
    assert.match(res.headers["x-request-id"], /^[0-9a-f-]{36}$/);
    assert.equal(res.headers["cache-control"], "no-store");
  });

  it("marks account, trip, notification and admin answers as not cacheable, even a 401", async () => {
    for (const path of ["/api/trips", "/api/users/profile", "/api/notifications", "/api/admin/users", "/api/auth/me"]) {
      const res = await client().get(path);
      assert.equal(res.status, 401, path);
      assert.equal(res.headers["cache-control"], "no-store", path);
    }
  });

  it("refuses an oversized body (413) and malformed JSON (400) with the standard error shape", async () => {
    const big = await client().request("POST", "/api/auth/login", { body: { email: "a@b.co", password: "x".repeat(300_000) } });
    assert.equal(big.status, 413);
    assert.equal(big.json.success, false);

    const bad = await client().request("POST", "/api/auth/login", { headers: { "Content-Type": "application/json" }, body: "{not json" });
    assert.ok([400, 413].includes(bad.status));
  });

  it("answers an unknown route with the standard 404 and no internals", async () => {
    const res = await client().get("/api/does-not-exist");
    assert.equal(res.status, 404);
    assert.equal(res.json.success, false);
    assert.equal(JSON.stringify(res.json).includes("at "), false);
  });
});

describe("error responses", () => {
  const fakeRes = () => {
    const out = { status: 0, body: null, headers: {} };
    return Object.assign(out, {
      status(code) {
        out.status = code;
        return out;
      },
      json(body) {
        out.body = body;
        return out;
      },
      set() {
        return out;
      },
      setHeader() {
        return out;
      },
    });
  };

  it("hides the message and stack of an unexpected error", () => {
    const res = fakeRes();
    errorHandler(new Error("secret internal detail"), { log: { error() {} } }, res, () => {});
    assert.equal(res.status, 500);
    assert.equal(JSON.stringify(res.body).includes("secret internal detail"), false);
    assert.equal(JSON.stringify(res.body).includes("stack"), false);
  });
});
