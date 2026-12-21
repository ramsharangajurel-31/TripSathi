import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FESTIVALS } from "../src/data/festivals.js";
import { festivalsForMonth, monthRange, toCalendarFallback, toCalendarFestival } from "../src/utils/festivalCalendar.js";

const occurrence = (startDate, endDate, status = "official") => ({ year: Number(startDate.slice(0, 4)), status, startDate, ...(endDate && { endDate }) });
const festival = (id, months, occurrences = []) => ({ id, name: id, months, when: "", blurb: "", tip: "", places: [], occurrences });
const ids = (list) => list.map((item) => item.festival.id);

describe("monthRange", () => {
  it("gives the first and last day, including leap years", () => {
    assert.deepEqual(monthRange(2027, 1), { start: "2027-02-01", end: "2027-02-28" });
    assert.deepEqual(monthRange(2028, 1), { start: "2028-02-01", end: "2028-02-29" });
    assert.deepEqual(monthRange(2026, 11), { start: "2026-12-01", end: "2026-12-31" });
  });
});

describe("festivalsForMonth", () => {
  const dashain = festival("dashain", [8, 9], [occurrence("2026-10-11", "2026-10-11"), occurrence("2026-10-17", "2026-10-23")]);

  it("shows a festival with its exact days in the month they fall in", () => {
    const shown = festivalsForMonth([dashain], 2026, 9);
    assert.deepEqual(ids(shown), ["dashain"]);
    assert.equal(shown[0].occurrences.length, 2);
    assert.equal(shown[0].occurrences[0].startDate, "2026-10-11");
  });

  it("does not show a dated festival in a usual month the year's dates are not in", () => {
    // Dashain usually covers September too, but in 2026 its dates are all in October.
    assert.deepEqual(festivalsForMonth([dashain], 2026, 8), []);
  });

  it("shows it as approximate in a year that has no dated occurrence", () => {
    const shown = festivalsForMonth([dashain], 2027, 9);
    assert.deepEqual(ids(shown), ["dashain"]);
    assert.deepEqual(shown[0].occurrences, []);
  });

  it("finds a range that crosses a month boundary in both months", () => {
    const crossing = festival("x", [0], [occurrence("2026-10-30", "2026-11-03")]);
    assert.deepEqual(ids(festivalsForMonth([crossing], 2026, 9)), ["x"]);
    assert.deepEqual(ids(festivalsForMonth([crossing], 2026, 10)), ["x"]);
    assert.deepEqual(festivalsForMonth([crossing], 2026, 11), []);
  });

  it("shows a festival with dates outside its usual months where the dates are", () => {
    const losar = festival("losar", [1, 2], [occurrence("2026-12-30")]);
    assert.deepEqual(ids(festivalsForMonth([losar], 2026, 11)), ["losar"]);
  });

  it("puts exact dates before approximate ones, earliest first", () => {
    const list = [festival("b-approx", [11]), festival("late", [5], [occurrence("2026-12-30")]), festival("early", [5], [occurrence("2026-12-24")])];
    assert.deepEqual(ids(festivalsForMonth(list, 2026, 11)), ["early", "late", "b-approx"]);
  });

  it("works with the built-in list, which has no dated occurrences", () => {
    const list = FESTIVALS.map(toCalendarFallback);
    for (let month = 0; month < 12; month += 1) {
      const expected = FESTIVALS.filter((item) => item.months.includes(month)).map((item) => item.id).sort();
      assert.deepEqual(ids(festivalsForMonth(list, 2027, month)).sort(), expected, `month ${month}`);
    }
  });
});

describe("toCalendarFestival", () => {
  it("turns server months (1 to 12) into calendar months (0 to 11) and drops undated occurrences", () => {
    const result = toCalendarFestival({
      slug: "holi",
      name: "Holi",
      usualTiming: "March",
      months: [3],
      blurb: "Colours",
      places: ["kathmandu"],
      occurrences: [{ year: 2027, status: "official", startDate: "2027-03-21" }, { year: 2028, status: "unconfirmed" }],
    });
    assert.deepEqual(result.months, [2]);
    assert.equal(result.id, "holi");
    assert.equal(result.occurrences.length, 1);
  });
});
