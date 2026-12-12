import assert from "node:assert/strict";
import { describe, it } from "node:test";

process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { coordinatesFor } = await import("../src/services/weather/coordinates.js");
const { describeCode, describeCurrent } = await import("../src/services/weather/openMeteo.js");
const { averageYears, chooseMode, rainLevel, shiftYears, summarize } = await import(
  "../src/services/weather/weather.service.js"
);
const { weatherQuery } = await import("../src/validators/weather.js");

describe("weather coordinates", () => {
  it("uses the destination's own location first (GeoJSON is longitude, latitude)", () => {
    assert.deepEqual(coordinatesFor({ slug: "pokhara", location: { coordinates: [84.1, 28.3] } }), {
      latitude: 28.3,
      longitude: 84.1,
    });
  });

  it("falls back to a known point, and gives null for an unknown place", () => {
    assert.deepEqual(coordinatesFor({ slug: "pokhara" }), { latitude: 28.2096, longitude: 83.9856 });
    assert.equal(coordinatesFor({ slug: "atlantis" }), null);
    assert.equal(coordinatesFor(null), null);
  });
});

describe("weather dates", () => {
  it("shifts a date back whole years, and 29 February to 28 February", () => {
    assert.equal(shiftYears("2027-03-10", 1), "2026-03-10");
    assert.equal(shiftYears("2028-02-29", 1), "2027-02-28");
    assert.equal(shiftYears("2028-02-29", 4), "2024-02-29");
  });

  it("uses a real forecast only inside the next 16 days", () => {
    assert.equal(chooseMode("2027-01-01", "2027-01-05", "2027-01-01"), "forecast");
    assert.equal(chooseMode("2027-01-10", "2027-01-16", "2027-01-01"), "forecast");
    assert.equal(chooseMode("2027-01-10", "2027-01-17", "2027-01-01"), "typical");
    assert.equal(chooseMode("2026-12-30", "2027-01-02", "2027-01-01"), "typical");
    assert.equal(chooseMode("2027-03-10", "2027-03-13", "2027-01-01"), "typical");
  });

  it("validates the query: real dates, in order, at most 31 days", () => {
    assert.equal(weatherQuery.safeParse({ from: "2027-03-10", to: "2027-03-13" }).success, true);
    assert.equal(weatherQuery.safeParse({ from: "2027-03-10", to: "2027-04-09" }).success, true); // 31 days
    assert.equal(weatherQuery.safeParse({ from: "2027-03-10", to: "2027-04-10" }).success, false); // 32 days
    assert.equal(weatherQuery.safeParse({ from: "2027-03-13", to: "2027-03-10" }).success, false);
    assert.equal(weatherQuery.safeParse({ from: "2027-02-31", to: "2027-03-01" }).success, false);
    assert.equal(weatherQuery.safeParse({ from: "10/03/2027", to: "2027-03-13" }).success, false);
    assert.equal(weatherQuery.safeParse({ from: "2027-03-10" }).success, false);
    assert.equal(weatherQuery.safeParse({ from: "2027-03-10", to: "2027-03-13", extra: 1 }).success, false);
  });
});

describe("weather summary", () => {
  it("describes weather codes in plain words", () => {
    assert.equal(describeCode(0), "Clear sky");
    assert.equal(describeCode(95), "Thunderstorms");
    assert.equal(describeCode(999), "Mixed conditions");
  });

  it("only calls it rain right now when rain is actually falling", () => {
    assert.equal(describeCurrent(51, 0), "Damp, overcast"); // drizzle code, dry air
    assert.equal(describeCurrent(61, 0.1), "Damp, overcast");
    assert.equal(describeCurrent(51, 0.2), "Drizzle");
    assert.equal(describeCurrent(65, 3), "Heavy rain");
    assert.equal(describeCurrent(1, 0), "Mostly clear");
    assert.equal(describeCurrent(95, 0), "Thunderstorms"); // not a rain code: kept
    assert.equal(describeCurrent(51, null), "Damp, overcast");
  });

  it("works out the rain level from the average rain per day", () => {
    assert.equal(rainLevel(0), "Low");
    assert.equal(rainLevel(1.5), "Moderate");
    assert.equal(rainLevel(6), "High");
  });

  it("summarises a stay: range, rain, rainy days and advice", () => {
    const days = [
      { minC: 4, maxC: 18, rainMm: 0 },
      { minC: 6, maxC: 21, rainMm: 12 },
      { minC: 5, maxC: 19, rainMm: 6 },
    ];
    const result = summarize(days, "forecast");

    assert.equal(result.minC, 4);
    assert.equal(result.maxC, 21);
    assert.equal(result.totalRainMm, 18);
    assert.equal(result.rainyDays, 2);
    assert.equal(result.rain, "High");
    assert.match(result.advice, /rain gear/);
    assert.match(result.advice, /warm layers/);
  });

  it("gives gentle advice for a mild, dry stay", () => {
    const result = summarize([{ minC: 15, maxC: 25, rainMm: 0 }], "typical");
    assert.equal(result.rain, "Low");
    assert.equal(result.advice, "Light layers work well.");
  });

  it("averages the same dates across years, by position in the range", () => {
    const year = (max) => [
      { minC: 10, maxC: max, rainMm: 0 },
      { minC: 12, maxC: max + 2, rainMm: 6 },
    ];
    const days = averageYears([year(20), year(22), year(24)], "2027-03-10", "2027-03-11");

    assert.equal(days.length, 2);
    assert.equal(days[0].date, "2027-03-10");
    assert.equal(days[0].maxC, 22);
    assert.equal(days[1].date, "2027-03-11");
    assert.equal(days[1].maxC, 24);
    assert.equal(days[1].rainMm, 6);
  });

  it("copes with a year that is missing the last day", () => {
    const full = [{ minC: 10, maxC: 20, rainMm: 0 }, { minC: 10, maxC: 30, rainMm: 0 }];
    const short = [{ minC: 10, maxC: 20, rainMm: 0 }];
    const days = averageYears([full, short], "2027-03-10", "2027-03-11");

    assert.equal(days[1].maxC, 30);
  });
});
