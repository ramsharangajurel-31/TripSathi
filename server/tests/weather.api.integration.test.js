import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Destination, RefreshToken, User } = await import("../src/models/index.js");
const { addDays, todayISO } = await import("../src/services/planner/dates.js");
const { clearWeatherCache } = await import("../src/services/weather/weather.service.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

const PASSWORD = "Test@12345";
const ORIGIN = env.clientOrigins[0];
const HIGH = { limit: 100000 };
const realFetch = globalThis.fetch;

// A pretend Open-Meteo. It records every call and answers for the dates asked.
function installFakeWeather({ fail = false, throws = false } = {}) {
  const calls = [];

  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    calls.push(url);
    if (throws) throw new TypeError("network down");
    if (fail) return { ok: false, status: 500, json: async () => ({}) };

    const start = url.searchParams.get("start_date");
    const end = url.searchParams.get("end_date");
    const year = Number(start.slice(0, 4));
    const isForecast = url.hostname === "api.open-meteo.com";

    const dates = [];
    for (let time = Date.parse(start); time <= Date.parse(end); time += 86_400_000) {
      dates.push(new Date(time).toISOString().slice(0, 10));
    }

    // Archive answers differ by year, so averaging can be checked: 20, 22, 24 ...
    const max = isForecast ? 25 : 20 + (2027 - year) * 2;
    const daily = {
      time: dates,
      temperature_2m_max: dates.map(() => max),
      temperature_2m_min: dates.map(() => 12),
      precipitation_sum: dates.map(() => 2),
    };
    if (isForecast) {
      daily.precipitation_probability_max = dates.map(() => 60);
      daily.weather_code = dates.map(() => 61);
    }
    return { ok: true, status: 200, json: async () => ({ daily }) };
  };

  return calls;
}

describe("the weather API against a real database", () => {
  let server;
  let base;
  let traveler;

  const newClient = () => new TestClient(base, ORIGIN);
  const weather = (slug, from, to) => traveler.get(`/api/weather/destinations/${slug}?from=${from}&to=${to}`);

  before(async () => {
    await connectTestDatabase();
    await clearCollections(User, RefreshToken);
    await seedTestCatalog();

    server = await listen(
      createApp({
        rateLimit: HIGH,
        authLimits: { register: HIGH, login: HIGH, refresh: HIGH, credentials: HIGH },
      })
    );
    base = `http://127.0.0.1:${server.address().port}`;

    traveler = newClient();
    const res = await traveler.post("/api/auth/register", {
      fullName: "Weather Watcher",
      email: "weather@example.com",
      phone: "9841234567",
      password: PASSWORD,
    });
    assert.equal(res.status, 201, JSON.stringify(res.json));
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    clearWeatherCache();
  });

  after(async () => {
    globalThis.fetch = realFetch;
    server?.close();
    await clearCollections(User, RefreshToken, Destination);
    await disconnectDatabase();
  });

  it("needs a signed-in user", async () => {
    const calls = installFakeWeather();
    const res = await newClient().get("/api/weather/destinations/pokhara?from=2027-03-10&to=2027-03-13");

    assert.equal(res.status, 401);
    assert.equal(calls.length, 0);
  });

  it("rejects bad dates and unknown or hidden destinations without calling the service", async () => {
    const calls = installFakeWeather();
    const today = todayISO();

    assert.equal((await traveler.get("/api/weather/destinations/pokhara")).status, 400);
    assert.equal((await weather("pokhara", "2027-02-31", "2027-03-01")).status, 400);
    assert.equal((await weather("pokhara", addDays(today, 5), addDays(today, 3))).status, 400);
    assert.equal((await weather("pokhara", today, addDays(today, 40))).status, 400);

    const unknown = await weather("atlantis", today, addDays(today, 2));
    assert.equal(unknown.status, 404);
    assert.equal(unknown.json.error.code, "DESTINATION_NOT_FOUND");

    await Destination.updateOne({ slug: "ilam" }, { status: "inactive" });
    assert.equal((await weather("ilam", today, addDays(today, 2))).status, 404);
    await Destination.updateOne({ slug: "ilam" }, { status: "active" });

    assert.equal(calls.length, 0);
  });

  it("gives a real forecast for the next days, and reuses the answer", async () => {
    const calls = installFakeWeather();
    const from = addDays(todayISO(), 2);
    const to = addDays(todayISO(), 4);

    const res = await weather("pokhara", from, to);
    assert.equal(res.status, 200, JSON.stringify(res.json));

    const data = res.json.data;
    assert.equal(data.mode, "forecast");
    assert.equal(data.source, "Open-Meteo");
    assert.equal(data.destination.slug, "pokhara");
    assert.equal(data.days.length, 3);
    const { date, minC, maxC, rainMm, rainChance, summary } = data.days[0];
    assert.deepEqual({ date, minC, maxC, rainMm, rainChance, summary }, { date: from, minC: 12, maxC: 25, rainMm: 2, rainChance: 60, summary: "Rain" });
    assert.ok("windGustKph" in data.days[0] && "snowCm" in data.days[0], "wind and snow are included");
    assert.equal(data.summary.rainyDays, 3);
    assert.equal(data.summary.rain, "Moderate");

    assert.equal(calls.length, 1);
    assert.equal(calls[0].hostname, "api.open-meteo.com");
    assert.equal(calls[0].searchParams.get("elevation"), String(data.destination.altitudeM));
    assert.equal(calls[0].searchParams.get("latitude"), "28.2096");

    assert.equal((await weather("pokhara", from, to)).status, 200);
    assert.equal(calls.length, 1, "the second answer comes from the cache");
  });

  it("gives typical weather for dates further ahead: the average of earlier years", async () => {
    const calls = installFakeWeather();
    const from = "2027-03-10";

    const res = await weather("pokhara", from, "2027-03-13");
    assert.equal(res.status, 200, JSON.stringify(res.json));

    const data = res.json.data;
    assert.equal(data.mode, "typical");
    assert.deepEqual(data.basedOnYears, [2026, 2025, 2024]);
    assert.equal(data.days.length, 4);
    assert.equal(data.days[0].date, from);
    assert.equal(data.days[0].maxC, 24); // average of 22, 24 and 26
    assert.equal(data.days[0].rainChance, null);

    assert.equal(calls.length, 3);
    assert.ok(calls.every((url) => url.hostname === "archive-api.open-meteo.com"));
    assert.deepEqual(
      calls.map((url) => url.searchParams.get("start_date")).sort(),
      ["2024-03-10", "2025-03-10", "2026-03-10"]
    );
  });

  it("answers 502 when the weather service fails, and does not cache the failure", async () => {
    installFakeWeather({ fail: true });
    const from = addDays(todayISO(), 6);
    const to = addDays(todayISO(), 7);

    const failed = await weather("chitwan", from, to);
    assert.equal(failed.status, 502);
    assert.equal(failed.json.error.code, "WEATHER_UNAVAILABLE");

    installFakeWeather({ throws: true });
    assert.equal((await weather("chitwan", from, to)).status, 502);

    installFakeWeather();
    assert.equal((await weather("chitwan", from, to)).status, 200);
  });

  it("shows the weather right now for every destination without signing in, and caches it", async () => {
    const asked = [];
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      asked.push(url);

      const count = url.searchParams.get("latitude").split(",").length;
      const answer = (index) => ({
        current: {
          time: "2027-01-01T12:00",
          temperature_2m: 18.4 + index,
          apparent_temperature: 17,
          relative_humidity_2m: 55,
          precipitation: 0,
          weather_code: 1,
          wind_speed_10m: 9.6,
          is_day: 1,
        },
      });
      const body = count === 1 ? answer(0) : Array.from({ length: count }, (_, index) => answer(index));
      return { ok: true, status: 200, json: async () => body };
    };

    const res = await newClient().get("/api/weather/current");
    assert.equal(res.status, 200, JSON.stringify(res.json));

    const list = res.json.data;
    assert.equal(list.length, await Destination.countDocuments({ status: "active" }));
    const pokhara = list.find((item) => item.slug === "pokhara");
    assert.equal(pokhara.summary, "Mostly clear");
    assert.equal(pokhara.feelsLikeC, 17);
    assert.equal(pokhara.windKph, 10);
    assert.equal(Number.isInteger(pokhara.tempC), true);
    assert.equal(pokhara.isDay, true);

    assert.equal(asked.length, 1, "all destinations are asked in ONE request");
    assert.equal(asked[0].searchParams.get("latitude").split(",").length, list.length);

    assert.equal((await newClient().get("/api/weather/current")).status, 200);
    assert.equal(asked.length, 1, "the second answer comes from the cache");

    assert.equal((await newClient().get("/api/weather/current?x=1")).status, 400);
  });

  it("answers 502 for the right-now list when the weather service fails, and does not cache it", async () => {
    installFakeWeather({ fail: true });

    const failed = await newClient().get("/api/weather/current");
    assert.equal(failed.status, 502);
    assert.equal(failed.json.error.code, "WEATHER_UNAVAILABLE");
  });
});
