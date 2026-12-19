import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";
// A fake key and address: the model call below is replaced, so nothing is sent or paid for.
process.env.AI_PROVIDER = "openai";
process.env.AI_API_KEY = "test-key-not-real";
process.env.AI_BASE_URL = "https://ai.example.test/v1";

// Needs your Atlas TEST database, like the other *.integration tests.

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, AiUsage, Attraction, Destination, RefreshToken, Trip, TripVersion, User } = await import("../src/models/index.js");
const { addDays, todayISO } = await import("../src/services/planner/dates.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

const ORIGIN = env.clientOrigins[0];
const HIGH = { limit: 100000 };
const realFetch = globalThis.fetch;
let modelRequests = [];
let script = [];

const departure = () => addDays(todayISO(), 60);
const requirements = () => ({
  startingLocation: "Kathmandu",
  destinationIds: ["pokhara"],
  departureDate: departure(),
  returnDate: addDays(departure(), 2),
  adults: 2,
  children: 0,
  budgetTotal: 90000,
  budgetCategory: "standard",
  interests: ["nature"],
  preferences: { accommodation: "hotel", transport: "tourist-bus", intensity: "moderate", pace: "balanced" },
});

describe("the trip assistant against a real database", () => {
  let server;
  let owner;
  let stranger;
  let admin;
  let counter = 0;
  const base = () => `http://127.0.0.1:${server.address().port}`;
  const wipe = () => clearCollections(User, RefreshToken, Trip, TripVersion, Destination, Attraction, Activity, AiUsage);

  async function signUp(label) {
    const client = new TestClient(base(), ORIGIN);
    const res = await client.post("/api/auth/register", { fullName: label, email: `aitrip${Date.now()}${++counter}@example.com`, phone: "9841234567", password: "Test@12345" });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return { client, id: res.json.data.user.id };
  }

  before(async () => {
    globalThis.fetch = async (url, options) => {
      if (String(url).startsWith("https://ai.example.test/")) {
        modelRequests.push(JSON.parse(options.body));
        const next = script.shift() ?? { content: "Fallback text." };
        return new Response(JSON.stringify({ choices: [{ message: next }], usage: { prompt_tokens: 120, completion_tokens: 30 } }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return realFetch(url, options);
    };
    await connectTestDatabase();
    await wipe();
    await seedTestCatalog();
    server = await listen(createApp({ rateLimit: HIGH, authLimits: { register: HIGH, login: HIGH, refresh: HIGH, credentials: HIGH, planning: HIGH, tripCreate: HIGH, aiChat: { visitor: 1000, user: 1000 }, aiExtract: { visitor: 1000, user: 1000 } } }));
    owner = (await signUp("Trip Owner")).client;
    stranger = (await signUp("Stranger")).client;
    const adminSignup = await signUp("AI Admin");
    admin = adminSignup.client;
    await User.updateOne({ _id: adminSignup.id }, { role: "admin" });
  });

  after(async () => {
    globalThis.fetch = realFetch;
    server?.close();
    await wipe();
    await disconnectDatabase();
  });

  const ask = (client, body) => client.post("/api/ai/chat", body);

  it("a trip chat needs sign-in", async () => {
    const res = await ask(new TestClient(base(), ORIGIN), { messages: [{ role: "user", content: "hi" }], tripId: "abc" });
    assert.equal(res.status, 401, JSON.stringify(res.json));
  });

  it("another traveller's trip is not found and the model is never called", async () => {
    const trip = (await owner.post("/api/trips", requirements())).json.data;
    modelRequests = [];
    const res = await ask(stranger, { messages: [{ role: "user", content: "hi" }], tripId: trip.id });
    assert.equal(res.status, 404, JSON.stringify(res.json));
    assert.equal(modelRequests.length, 0);
  });

  it("answers about the owner's trip, runs a requested tool, and records usage without any text", async () => {
    const trip = (await owner.post("/api/trips", requirements())).json.data;
    modelRequests = [];
    script = [
      { content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "get_costs", arguments: "{}" } }] },
      { content: "Your estimated total is shown in the trip facts." },
    ];

    const secret = "my-private-question-xyz";
    const res = await ask(owner, { messages: [{ role: "user", content: secret }], tripId: trip.id });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.data.tripAware, true);
    assert.deepEqual(res.json.data.toolsUsed, ["get_costs"]);

    assert.equal(modelRequests.length, 2);
    assert.match(modelRequests[0].messages[0].content, new RegExp(trip.title.split(" ")[0]));
    assert.ok(modelRequests[0].tools.length === 6);

    // Only this call: the earlier test's refused request is recorded as an error row.
    const rows = await AiUsage.find({ feature: "trip-chat", status: "ok" }).lean();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].status, "ok");
    assert.equal(rows[0].inputTokens, 240);
    assert.equal(rows[0].outputTokens, 60);
    assert.deepEqual(rows[0].toolsUsed, ["get_costs"]);
    assert.ok(!JSON.stringify(rows[0]).includes(secret), "no question text is stored");
  });

  it("a visitor's chat is unchanged: no trip facts, no tools, and it is recorded as a plain chat", async () => {
    modelRequests = [];
    script = [{ content: "Hello!" }];
    const res = await ask(new TestClient(base(), ORIGIN), { messages: [{ role: "user", content: "hi" }] });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(modelRequests[0].tools, undefined);
    assert.equal((await AiUsage.countDocuments({ feature: "chat" })) >= 1, true);
  });

  it("a failed call is recorded as an error", async () => {
    globalThis.fetch = async (url, options) => (String(url).startsWith("https://ai.example.test/") ? new Response("{}", { status: 401 }) : realFetch(url, options));
    const before = await AiUsage.countDocuments({ status: "error" });
    const res = await ask(new TestClient(base(), ORIGIN), { messages: [{ role: "user", content: "hi" }] });
    assert.equal(res.status, 502);
    assert.equal(await AiUsage.countDocuments({ status: "error" }), before + 1);
  });

  it("only admins read the usage summary", async () => {
    assert.equal((await owner.get("/api/admin/ai-usage")).status, 403);
    const res = await admin.get("/api/admin/ai-usage?days=7");
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.ok(res.json.data.totals.calls >= 1);
    assert.equal(res.json.data.totals.estimatedCostUsd, null, "no prices set, so no cost estimate");
    assert.equal((await admin.get("/api/admin/ai-usage?days=500")).status, 400);
  });
});
