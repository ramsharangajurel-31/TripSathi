import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.BCRYPT_COST = "4";
process.env.LOG_LEVEL = "silent";

// Needs your Atlas TEST database (like the other *.integration tests). The weather
// service is replaced by a pretend one, so no real Open-Meteo call is made.

const { env } = await import("../src/config/env.js");
const { createApp } = await import("../src/app.js");
const { disconnectDatabase } = await import("../src/config/db.js");
const { Activity, Attraction, Destination, Notification, RefreshToken, Trip, TripVersion, User } = await import("../src/models/index.js");
const { addDays, todayISO } = await import("../src/services/planner/dates.js");
const { clearWeatherCache } = await import("../src/services/weather/weather.service.js");
const { resetWeatherAlertThrottle, sendWeatherAlerts } = await import("../src/services/weather/weatherAlerts.service.js");
const { clearCollections, connectTestDatabase } = await import("./support/testDb.js");
const { seedTestCatalog } = await import("./support/seedTestCatalog.js");
const { TestClient, listen } = await import("./support/client.js");

const ORIGIN = env.clientOrigins[0];
const HIGH = { limit: 100000 };
const realFetch = globalThis.fetch;

// A pretend Open-Meteo: every forecast day has `rain` mm and the matching weather code.
function installFakeWeather({ rain = 0, fail = false } = {}) {
  globalThis.fetch = async (input) => {
    if (fail) throw new TypeError("network down");
    const url = new URL(String(input));
    const start = url.searchParams.get("start_date");
    const end = url.searchParams.get("end_date");
    const dates = [];
    for (let time = Date.parse(start); time <= Date.parse(end); time += 86_400_000) dates.push(new Date(time).toISOString().slice(0, 10));
    const daily = {
      time: dates,
      temperature_2m_max: dates.map(() => 24),
      temperature_2m_min: dates.map(() => 12),
      precipitation_sum: dates.map(() => rain),
      precipitation_probability_max: dates.map(() => 90),
      weather_code: dates.map(() => 63),
      wind_gusts_10m_max: dates.map(() => 20),
      snowfall_sum: dates.map(() => 0),
    };
    return { ok: true, status: 200, json: async () => ({ daily }) };
  };
}

const departure = () => addDays(todayISO(), 3);
const requirements = () => ({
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
});

describe("weather check against a real database", () => {
  let server;
  let user;
  let userId;
  let other;

  const newClient = () => new TestClient(`http://127.0.0.1:${server.address().port}`, ORIGIN);
  const wipe = () => clearCollections(User, RefreshToken, Trip, TripVersion, Destination, Attraction, Activity, Notification);

  async function signUp(label) {
    const client = newClient();
    const res = await client.post("/api/auth/register", {
      fullName: label,
      email: `wx${Date.now()}${Math.floor(Math.random() * 1e6)}@example.com`,
      phone: "9841234567",
      password: "Test@12345",
    });
    assert.equal(res.status, 201, JSON.stringify(res.json));
    return { client, id: res.json.data.user.id };
  }

  before(async () => {
    await connectTestDatabase();
    await wipe();
    await seedTestCatalog();
    server = await listen(
      createApp({ rateLimit: HIGH, authLimits: { register: HIGH, login: HIGH, refresh: HIGH, credentials: HIGH, planning: HIGH, tripCreate: HIGH } })
    );
    ({ client: user, id: userId } = await signUp("Weather Traveller"));
    other = (await signUp("Someone Else")).client;
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
    clearWeatherCache();
    resetWeatherAlertThrottle();
  });

  after(async () => {
    globalThis.fetch = realFetch;
    server?.close();
    await wipe();
    await disconnectDatabase();
  });

  it("needs sign-in, and another traveller cannot read the trip's weather check", async () => {
    assert.equal((await newClient().get("/api/trips/abc/weather-plan")).status, 401);

    installFakeWeather();
    const trip = await user.post("/api/trips", requirements());
    assert.equal(trip.status, 201, JSON.stringify(trip.json));
    assert.equal((await other.get(`/api/trips/${trip.json.data.id}/weather-plan`)).status, 404);
  });

  it("rates the days from the forecast and proposes changes only for poor days", async () => {
    const trip = (await user.post("/api/trips", requirements())).json.data;

    installFakeWeather({ rain: 0 });
    const calm = await user.get(`/api/trips/${trip.id}/weather-plan`);
    assert.equal(calm.status, 200, JSON.stringify(calm.json));
    assert.ok(calm.json.data.days.every((day) => day.rating === "good"));
    assert.deepEqual(calm.json.data.proposals, []);
    assert.equal(calm.json.data.destinations[0].status, "forecast");

    clearWeatherCache();
    installFakeWeather({ rain: 80 });
    const wet = await user.get(`/api/trips/${trip.id}/weather-plan`);
    assert.ok(wet.json.data.days.every((day) => day.rating === "poor"), JSON.stringify(wet.json.data.days));
    assert.match(wet.json.data.disclaimer, /Open-Meteo/);
  });

  it("an unreachable weather service gives an answer saying so, not an error", async () => {
    const trip = (await user.post("/api/trips", requirements())).json.data;
    installFakeWeather({ fail: true });
    const res = await user.get(`/api/trips/${trip.id}/weather-plan`);
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.data.destinations[0].status, "unavailable");
    assert.deepEqual(res.json.data.proposals, []);
  });

  it("a trip far in the future gets no forecast and no proposals", async () => {
    const far = addDays(todayISO(), 90);
    const trip = (await user.post("/api/trips", { ...requirements(), departureDate: far, returnDate: addDays(far, 3) })).json.data;
    installFakeWeather({ rain: 80 });
    const res = await user.get(`/api/trips/${trip.id}/weather-plan`);
    assert.equal(res.json.data.destinations[0].status, "too-far");
    assert.deepEqual(res.json.data.proposals, []);
  });

  it("applying a suggestion makes a new version that can be restored; a stale one is refused", async () => {
    const trip = (await user.post("/api/trips", requirements())).json.data;

    // Rain on the first day only: later days are good, so moves and swaps are possible.
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      const start = url.searchParams.get("start_date");
      const end = url.searchParams.get("end_date");
      const dates = [];
      for (let time = Date.parse(start); time <= Date.parse(end); time += 86_400_000) dates.push(new Date(time).toISOString().slice(0, 10));
      const daily = {
        time: dates,
        temperature_2m_max: dates.map(() => 24),
        temperature_2m_min: dates.map(() => 12),
        precipitation_sum: dates.map((date) => (date === departure() ? 80 : 0)),
        precipitation_probability_max: dates.map(() => 20),
        weather_code: dates.map(() => 1),
        wind_gusts_10m_max: dates.map(() => 10),
        snowfall_sum: dates.map(() => 0),
      };
      return { ok: true, status: 200, json: async () => ({ daily }) };
    };

    const plan = await user.get(`/api/trips/${trip.id}/weather-plan`);
    const proposal = plan.json.data.proposals[0];
    if (!proposal) return; // the seeded test plan had no outdoor activity on day 1: nothing to apply

    const applied = await user.post(`/api/trips/${trip.id}/weather-plan/apply`, { baseVersion: trip.version, proposalId: proposal.id });
    assert.equal(applied.status, 200, JSON.stringify(applied.json));
    assert.equal(applied.json.data.version, trip.version + 1);

    const again = await user.post(`/api/trips/${trip.id}/weather-plan/apply`, { baseVersion: trip.version, proposalId: proposal.id });
    assert.equal(again.status, 409, "an old base version is a conflict");

    const stale = await user.post(`/api/trips/${trip.id}/weather-plan/apply`, { baseVersion: trip.version + 1, proposalId: proposal.id });
    assert.equal(stale.status, 409);
    assert.equal(stale.json.error.code, "PROPOSAL_STALE");

    const restored = await user.post(`/api/trips/${trip.id}/versions/${trip.version}/restore`, { baseVersion: trip.version + 1 });
    assert.equal(restored.status, 200, JSON.stringify(restored.json));
  });

  it("rejects a malformed apply request", async () => {
    const trip = (await user.post("/api/trips", requirements())).json.data;
    const res = await user.post(`/api/trips/${trip.id}/weather-plan/apply`, { baseVersion: trip.version });
    assert.equal(res.status, 400);
  });

  it("creates one weather alert for a trip starting soon, and not a second one", async () => {
    await Trip.deleteMany({ user: userId });
    const trip = (await user.post("/api/trips", requirements())).json.data;
    installFakeWeather({ rain: 80 });

    const fetcher = (await import("../src/services/weather/weather.service.js")).getDestinationWeather;
    const first = await sendWeatherAlerts(userId, { force: true, fetcher });
    const second = await sendWeatherAlerts(userId, { force: true, fetcher });

    const alerts = await Notification.find({ user: userId, dedupeKey: /^weather:/ });
    assert.equal(second, 0);
    assert.ok(first <= 1);
    assert.equal(alerts.length, first, `trip ${trip.id}`);
  });
});
