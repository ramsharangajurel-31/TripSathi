import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { MESSAGES, PATTERNS, languageOf, translateMessage } = await import("../src/i18n/ne.js");
const { TestClient, listen } = await import("./support/client.js");

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : name.endsWith(".js") ? [path] : [];
  });
}

describe("Nepali server messages", () => {
  it("reads the language from Accept-Language, defaulting to English", () => {
    assert.equal(languageOf("ne"), "ne");
    assert.equal(languageOf("ne-NP,en;q=0.8"), "ne");
    assert.equal(languageOf("en-US,ne;q=0.5"), "en");
    assert.equal(languageOf(undefined), "en");
    assert.equal(languageOf("nepali"), "en");
  });

  it("translates exact known messages and patterns, and leaves everything else alone", () => {
    assert.equal(translateMessage("Trip not found.", "ne"), MESSAGES["Trip not found."]);
    assert.equal(translateMessage("Trip not found.", "en"), "Trip not found.");
    assert.equal(translateMessage("Pokhara trip is over budget", "ne"), "Pokhara trip बजेटभन्दा बढी छ");
    assert.equal(translateMessage("Kathmandu starts in 3 days", "ne"), "Kathmandu 3 दिनमा सुरु हुन्छ");
    assert.equal(translateMessage("2 items still to pack or do, out of 9.", "ne"), "9 मध्ये 2 बुँदा अझै प्याक गर्न वा गर्न बाँकी छन्।");
    assert.equal(translateMessage("Some brand new error text.", "ne"), "Some brand new error text.");
    assert.equal(translateMessage("toString", "ne"), "toString", "never reads inherited properties");
    assert.equal(translateMessage(undefined, "ne"), undefined);
    assert.equal(PATTERNS.length > 0, true);
  });

  it("has a Nepali text for every error message written in the code", () => {
    const found = new Set();
    for (const file of files("src")) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/\b(?:badRequest|notFound|conflict|forbidden|unauthorized)\(\s*"([^"]+)"/g)) found.add(m[1]);
    }
    assert.ok(found.size > 20, "the scan found the messages");
    assert.deepEqual([...found].filter((message) => !Object.hasOwn(MESSAGES, message)), []);
  });

  it("is all Devanagari text with no empty entries", () => {
    for (const [key, value] of Object.entries(MESSAGES)) {
      assert.ok(/[\u0900-\u097F]/.test(value), `no Nepali letters: ${key}`);
    }
  });

  describe("over HTTP", () => {
    let server;
    let client;
    before(async () => {
      server = await listen(createApp({ rateLimit: { limit: 100000 } }));
      client = new TestClient(`http://127.0.0.1:${server.address().port}`, env.clientOrigins[0]);
    });
    after(() => server?.close());

    it("answers in Nepali only when asked, and the error code stays the same", async () => {
      const english = await client.get("/api/nothing-here");
      const nepali = await client.get("/api/nothing-here", { headers: { "Accept-Language": "ne" } });
      assert.equal(english.status, 404);
      assert.equal(nepali.status, 404);
      assert.equal(english.json.error.message, "Route not found.");
      assert.equal(nepali.json.error.message, MESSAGES["Route not found."]);
      assert.equal(nepali.json.error.code, english.json.error.code);
    });
  });
});

describe("Nepali place names in the seed data", () => {
  const load = (name) => {
    const raw = JSON.parse(readFileSync(`data/seed/${name}.json`, "utf8"));
    return Array.isArray(raw) ? raw : raw[name];
  };

  it("gives every destination and attraction a Nepali name in Devanagari", () => {
    for (const kind of ["destinations", "attractions"]) {
      const list = load(kind);
      assert.ok(list.length > 0);
      for (const item of list) {
        assert.ok(/^[\u0900-\u097F0-9 ,()–\-.]+$/.test(item.nameNe ?? ""), `${kind}: ${item.name} -> ${item.nameNe}`);
        assert.ok(item.nameNe.length <= 80);
      }
    }
  });

  it("is accepted by the models and stays optional", async () => {
    const { Attraction, Destination } = await import("../src/models/index.js");
    assert.ok(Destination.schema.path("nameNe"));
    assert.ok(Attraction.schema.path("nameNe"));
    assert.ok(!Destination.schema.path("nameNe").isRequired);
  });
});
