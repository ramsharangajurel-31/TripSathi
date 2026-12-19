import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getTripCosts } from "../src/services/planner/costs.js";
import { createCatalog } from "../src/services/planner/catalog.js";
import { WEATHER_RULES } from "../src/services/planner/weather/constants.js";
import { buildWeatherPlan, proposalToEdit } from "../src/services/planner/weather/replan.js";
import { isWeatherSensitive, rateDay } from "../src/services/planner/weather/rules.js";
import { applyEdit } from "../src/services/tripEdit.js";
import { datesByDestination, gatherForecasts } from "../src/services/weather/tripForecasts.js";

const dry = { minC: 12, maxC: 24, rainMm: 0, rainChance: 10, code: 1, windGustKph: 10, snowCm: 0 };
const withDay = (change) => ({ date: "2027-03-10", ...dry, ...change });

describe("rating a forecast day", () => {
  it("a dry calm day is good", () => {
    assert.deepEqual(rateDay(withDay({})), { rating: "good", reasons: [] });
  });

  it("rain: IMD moderate (15.6 mm) is caution, heavy (64.5 mm) is poor, at the exact boundaries", () => {
    assert.equal(rateDay(withDay({ rainMm: 15.5 })).rating, "good");
    assert.equal(rateDay(withDay({ rainMm: WEATHER_RULES.rain.cautionMm })).rating, "caution");
    assert.equal(rateDay(withDay({ rainMm: 64.4 })).rating, "caution");
    assert.equal(rateDay(withDay({ rainMm: WEATHER_RULES.rain.poorMm })).rating, "poor");
  });

  it("a high rain chance needs at least a light fall to count", () => {
    assert.equal(rateDay(withDay({ rainChance: 80, rainMm: 2.4 })).rating, "good");
    assert.equal(rateDay(withDay({ rainChance: 80, rainMm: 2.5 })).rating, "caution");
    assert.equal(rateDay(withDay({ rainChance: 79, rainMm: 5 })).rating, "good");
  });

  it("thunderstorms are poor", () => {
    for (const code of [95, 96, 99]) assert.equal(rateDay(withDay({ code })).rating, "poor");
    assert.equal(rateDay(withDay({ code: 61 })).rating, "good");
  });

  it("wind, snow and heat have caution and poor boundaries", () => {
    assert.equal(rateDay(withDay({ windGustKph: 39.9 })).rating, "good");
    assert.equal(rateDay(withDay({ windGustKph: 40 })).rating, "caution");
    assert.equal(rateDay(withDay({ windGustKph: 60 })).rating, "poor");
    assert.equal(rateDay(withDay({ snowCm: 0.9 })).rating, "good");
    assert.equal(rateDay(withDay({ snowCm: 1 })).rating, "caution");
    assert.equal(rateDay(withDay({ snowCm: 10 })).rating, "poor");
    assert.equal(rateDay(withDay({ maxC: 34.9 })).rating, "good");
    assert.equal(rateDay(withDay({ maxC: 35 })).rating, "caution");
    assert.equal(rateDay(withDay({ maxC: 40 })).rating, "poor");
  });

  it("the rating is the worst reason, and every reason is listed", () => {
    const result = rateDay(withDay({ rainMm: 20, windGustKph: 65 }));
    assert.equal(result.rating, "poor");
    assert.equal(result.reasons.length, 2);
  });

  it("missing data is never turned into a warning", () => {
    const result = rateDay({ date: "2027-03-10", minC: null, maxC: null, rainMm: null, rainChance: null, code: null });
    assert.deepEqual(result, { rating: "good", reasons: [] });
  });

  it("outdoor categories are weather-sensitive, indoor ones are not", () => {
    for (const category of ["nature", "adventure", "wildlife", "photography", "trekking"]) assert.equal(isWeatherSensitive(category), true);
    for (const category of ["culture", "food", "historical", "religious", "relaxation"]) assert.equal(isWeatherSensitive(category), false);
  });

  it("the rules are frozen", () => {
    assert.throws(() => {
      "use strict";
      WEATHER_RULES.rain.poorMm = 1;
    });
  });
});

// ---------- Replanning ----------

const activity = (id, destination, category, costPerPerson, intensity = "easy") => ({
  id,
  name: id.toUpperCase(),
  destination,
  category,
  costPerPerson,
  intensity,
  durationHours: 2,
});

const catalog = () =>
  createCatalog({
    destinations: [{ slug: "pokhara", name: "Pokhara", altitudeM: 800, interests: [] }],
    activities: [
      activity("paragliding", "pokhara", "adventure", 8000, "moderate"),
      activity("museum", "pokhara", "culture", 500),
      activity("cooking", "pokhara", "food", 3000),
      activity("hike", "pokhara", "nature", 0, "challenging"),
    ],
  });

const item = (id, category, costPerPerson) => ({ id: `i-${id}`, activityId: id, name: id.toUpperCase(), category, costPerPerson, durationHours: 2, notes: "" });

const trip = () => ({
  departureDate: "2027-03-10",
  returnDate: "2027-03-12",
  travelers: { adults: 2, children: 0 },
  budget: { total: 100000, category: "mid-range" },
  preferences: { pace: "balanced", intensity: "moderate" },
  days: [
    { id: "d1", dayNumber: 1, destinationId: "pokhara", slots: { morning: [item("paragliding", "adventure", 8000)], afternoon: [], evening: [] } },
    { id: "d2", dayNumber: 2, destinationId: "pokhara", slots: { morning: [], afternoon: [], evening: [] } },
    { id: "d3", dayNumber: 3, destinationId: "pokhara", slots: { morning: [], afternoon: [], evening: [] } },
  ],
});

const forecast = (...ratings) => ({
  pokhara: {
    status: "forecast",
    days: ratings.map((rainMm, index) => ({ date: `2027-03-${10 + index}`, ...dry, rainMm })),
  },
});

describe("weather replanning proposals", () => {
  it("rates each trip day, with the date worked out from the departure date", () => {
    const plan = buildWeatherPlan(catalog(), trip(), forecast(70, 0, 20));
    assert.deepEqual(plan.days.map((day) => [day.dayNumber, day.date, day.rating]), [
      [1, "2027-03-10", "poor"],
      [2, "2027-03-11", "good"],
      [3, "2027-03-12", "caution"],
    ]);
  });

  it("proposes a move to the nearest good day and a swap to an indoor activity", () => {
    const plan = buildWeatherPlan(catalog(), trip(), forecast(70, 0, 0));
    const move = plan.proposals.find((proposal) => proposal.type === "move");
    const swap = plan.proposals.find((proposal) => proposal.type === "swap");

    assert.equal(move.toDayNumber, 2);
    assert.equal(move.costChange, 0);
    // The nearest-priced indoor activity within the intensity limit: museum (500) is 7,500 away; cooking (3,000) is 5,000 away.
    assert.equal(swap.replacement, "COOKING");
    assert.equal(swap.costChange, (3000 - 8000) * 2);
  });

  it("proposes nothing when no day is poor, or when the activity is indoors", () => {
    assert.deepEqual(buildWeatherPlan(catalog(), trip(), forecast(20, 0, 0)).proposals, []);

    const indoor = trip();
    indoor.days[0].slots.morning = [item("museum", "culture", 500)];
    assert.deepEqual(buildWeatherPlan(catalog(), indoor, forecast(70, 0, 0)).proposals, []);
  });

  it("does not move to a day that is full or not good, and never swaps in an activity already in the trip", () => {
    const full = trip();
    full.preferences.pace = "relaxed"; // 1 activity per day
    full.days[1].slots.morning = [item("hike", "nature", 0)];
    full.days[2].slots.morning = [item("museum", "culture", 500)];
    const plan = buildWeatherPlan(catalog(), full, forecast(70, 0, 0));
    assert.equal(plan.proposals.filter((proposal) => proposal.type === "move").length, 0);
    assert.ok(plan.proposals.every((proposal) => proposal.replacement !== "MUSEUM"));
  });

  it("a swap respects the intensity limit", () => {
    const easy = trip();
    easy.preferences.intensity = "easy";
    const onlyHard = createCatalog({
      destinations: [{ slug: "pokhara", name: "Pokhara", altitudeM: 800, interests: [] }],
      activities: [activity("paragliding", "pokhara", "adventure", 8000, "moderate"), activity("tough-museum", "pokhara", "culture", 500, "challenging")],
    });
    const plan = buildWeatherPlan(onlyHard, easy, forecast(70, 70, 70));
    assert.deepEqual(plan.proposals, []);
  });

  it("gives no ratings or proposals when there is no forecast, and says why", () => {
    for (const status of ["too-far", "past", "no-location", "unavailable"]) {
      const plan = buildWeatherPlan(catalog(), trip(), { pokhara: { status, message: "x" } });
      assert.ok(plan.days.every((day) => day.rating === null), status);
      assert.deepEqual(plan.proposals, [], status);
      assert.equal(plan.destinations[0].status, status);
    }
    assert.equal(buildWeatherPlan(catalog(), trip(), {}).destinations[0].status, "unavailable");
  });

  it("a partial forecast rates only the days it covers", () => {
    const plan = buildWeatherPlan(catalog(), trip(), forecast(70, 0));
    assert.deepEqual(plan.days.map((day) => day.rating), ["poor", "good", null]);
  });

  it("applying a move changes only the slots, and cost stays the same", () => {
    const original = trip();
    const plan = buildWeatherPlan(catalog(), original, forecast(70, 0, 0));
    const move = plan.proposals.find((proposal) => proposal.type === "move");

    const days = proposalToEdit(catalog(), original, move);
    const next = applyEdit(original, { days }, () => "i-new");
    assert.equal(next.days[0].slots.morning.length, 0);
    assert.equal(next.days[1].slots.morning[0].name, "PARAGLIDING");
    assert.equal(next.days[1].slots.morning[0].id, "i-paragliding", "the item keeps its id");
    assert.equal(original.days[0].slots.morning.length, 1, "the original trip is not changed");
    assert.equal(getTripCosts({ ...original, days: next.days }).activities, getTripCosts(original).activities, "moving changes no cost");
  });

  it("applying a swap replaces the activity with the catalog's own price", () => {
    const original = trip();
    const swap = buildWeatherPlan(catalog(), original, forecast(70, 0, 0)).proposals.find((proposal) => proposal.type === "swap");

    const next = applyEdit(original, { days: proposalToEdit(catalog(), original, swap) }, () => "i-new");
    const replaced = next.days[0].slots.morning[0];
    assert.equal(replaced.activityId, "cooking");
    assert.equal(replaced.costPerPerson, 3000);
    assert.equal(replaced.id, "i-new");
    assert.equal(getTripCosts({ ...original, days: next.days }).activities, 3000 * 2, "cost follows the new activity");
  });

  it("a proposal for a plan that has since changed is refused (null), not guessed", () => {
    const original = trip();
    const move = buildWeatherPlan(catalog(), original, forecast(70, 0, 0)).proposals.find((proposal) => proposal.type === "move");
    const changed = trip();
    changed.days[0].slots.morning = [];
    assert.equal(proposalToEdit(catalog(), changed, move), null);
    assert.equal(proposalToEdit(catalog(), original, { id: "other:d1:i-paragliding" }), null);
  });
});

// ---------- Collecting forecasts ----------

describe("collecting forecasts for a trip", () => {
  const now = Date.parse("2027-03-01T06:00:00Z"); // "today" is 2027-03-01 (Nepal)
  const tripOn = (departureDate, count = 3, destinationId = "pokhara") => ({
    departureDate,
    days: Array.from({ length: count }, (_, index) => ({ dayNumber: index + 1, destinationId })),
  });
  const fake = (calls) => async (slug, range) => {
    calls.push([slug, range.from, range.to]);
    return { days: [{ date: range.from }], summary: {} };
  };

  it("groups trip dates by destination and skips start places", () => {
    const mixed = tripOn("2027-03-10", 2);
    mixed.days.push({ dayNumber: 3, destinationId: "geo:27.7,85.3" });
    assert.deepEqual([...datesByDestination(mixed)], [["pokhara", ["2027-03-10", "2027-03-11"]]]);
  });

  it("asks for the days inside the 16-day window only", async () => {
    const calls = [];
    // Window: 2027-03-01 to 2027-03-16. The trip runs 14 to 18 March.
    const result = await gatherForecasts(tripOn("2027-03-14", 5), { now, fetcher: fake(calls) });
    assert.deepEqual(calls, [["pokhara", "2027-03-14", "2027-03-16"]]);
    assert.equal(result.pokhara.status, "forecast");
  });

  it("the window's last day is today + 15", async () => {
    const calls = [];
    await gatherForecasts(tripOn("2027-03-16", 1), { now, fetcher: fake(calls) });
    assert.equal(calls.length, 1);
    const far = [];
    const result = await gatherForecasts(tripOn("2027-03-17", 1), { now, fetcher: fake(far) });
    assert.equal(far.length, 0);
    assert.equal(result.pokhara.status, "too-far");
  });

  it("a trip in the past gets no forecast; a trip that began earlier asks from today", async () => {
    const calls = [];
    assert.equal((await gatherForecasts(tripOn("2027-02-20", 3), { now, fetcher: fake(calls) })).pokhara.status, "past");
    assert.equal(calls.length, 0);

    await gatherForecasts(tripOn("2027-02-27", 5), { now, fetcher: fake(calls) }); // 27 Feb to 3 Mar
    assert.deepEqual(calls, [["pokhara", "2027-03-01", "2027-03-03"]]);
  });

  it("turns a missing location and a service failure into a status, never an exception", async () => {
    const noLocation = async () => {
      throw Object.assign(new Error("x"), { code: "NO_LOCATION" });
    };
    const down = async () => {
      throw Object.assign(new Error("x"), { code: "WEATHER_UNAVAILABLE" });
    };
    assert.equal((await gatherForecasts(tripOn("2027-03-03"), { now, fetcher: noLocation })).pokhara.status, "no-location");
    assert.equal((await gatherForecasts(tripOn("2027-03-03"), { now, fetcher: down })).pokhara.status, "unavailable");
  });
});
