import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
// A fake key: the model call below is replaced, so nothing is ever sent or paid for.
process.env.AI_PROVIDER = "openai";
process.env.AI_API_KEY = "test-key-not-real";
process.env.AI_BASE_URL = "https://ai.example.test/v1";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, Attraction, Destination } = await import("../src/models/index.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

const realFetch = globalThis.fetch;
let modelCalls = [];
let modelAnswer = "";

describe("AI assistant routes", () => {
  let server;
  let client;

  before(async () => {
    // Only the call to the model is replaced; the test client keeps working.
    globalThis.fetch = async (url, options) => {
      if (String(url).startsWith("https://ai.example.test/")) {
        modelCalls.push({ url: String(url), headers: options.headers, ...JSON.parse(options.body) });
        return new Response(JSON.stringify({ choices: [{ message: { content: modelAnswer } }] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return realFetch(url, options);
    };
    await connectTestDatabase();
    await clearCollections(Activity, Attraction, Destination);
    await seedTestCatalog();
    server = await listen(createApp({ rateLimit: { limit: 100000 } }));
    client = new TestClient(`http://127.0.0.1:${server.address().port}`, env.clientOrigins[0]);
  });

  after(async () => {
    globalThis.fetch = realFetch;
    server?.close();
    await clearCollections(Activity, Attraction, Destination);
    await disconnectDatabase();
  });

  it("reports that AI is on", async () => {
    const res = await client.request("GET", "/api/ai/status");
    assert.equal(res.status, 200);
    assert.equal(res.json.data.enabled, true);
  });

  it("turns a description into a checked form and drops invented places", async () => {
    modelCalls = [];
    // A chatty reply with the JSON inside, as small models often give.
    modelAnswer =
      'Here you go: {"destinationIds":["pokhara","atlantis"],"adults":2,"children":1,"budgetTotal":80000,"interests":["nature","skydiving"],"understood":["A trip to Pokhara"],"questions":["How many days?"]}';
    const res = await client.post("/api/ai/extract", { text: "Pokhara for two adults and a child, around 80000" });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.deepEqual(res.json.data.form.destinationIds, ["pokhara"]);
    assert.deepEqual(res.json.data.form.interests, ["nature"]);
    assert.equal(res.json.data.form.adults, 2);
    assert.deepEqual(res.json.data.questions, ["How many days?"]);

    // The key goes only in the header to the provider, and the traveler's text is sent as a user message.
    assert.equal(modelCalls.length, 1);
    assert.equal(modelCalls[0].url, "https://ai.example.test/v1/chat/completions");
    assert.equal(modelCalls[0].messages[0].role, "system");
    assert.equal(modelCalls[0].messages[1].role, "user");
    assert.equal(modelCalls[0].headers.authorization, "Bearer test-key-not-real");
    assert.ok(!JSON.stringify(res.json).includes("test-key-not-real"));
  });

  it("answers a chat question and links the places it names", async () => {
    modelAnswer = "Pokhara is lovely in October.";
    const res = await client.post("/api/ai/chat", { messages: [{ role: "user", content: "Where in October?" }] });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.data.reply, "Pokhara is lovely in October.");
    assert.ok(res.json.data.places.some((place) => place.slug === "pokhara"));
  });

  it("refuses bad requests", async () => {
    assert.equal((await client.post("/api/ai/chat", { messages: [{ role: "system", content: "x" }] })).status, 400);
    assert.equal((await client.post("/api/ai/extract", { text: "hi" })).status, 400);
  });
});
