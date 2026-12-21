/* global process */
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { addDays, diffInDays, todayISO } from "../src/utils/formatDate.js";
import { validateDateRange } from "../src/utils/validation.js";

const ORIGINAL_TZ = process.env.TZ;
afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});

// The visitor's own time zone must never change a date. These cover Nepal, UTC,
// zones behind and ahead of Nepal, and zones with daylight saving.
const ZONES = ["Asia/Kathmandu", "UTC", "America/New_York", "Pacific/Auckland", "Europe/London", "Asia/Tokyo"];

describe("today in Nepal", () => {
  it("changes at midnight in Nepal (UTC+5:45), not at the visitor's midnight", () => {
    assert.equal(todayISO(new Date("2026-12-19T18:14:59Z")), "2026-12-19"); // 23:59:59 in Nepal
    assert.equal(todayISO(new Date("2026-12-19T18:15:00Z")), "2026-12-20"); // 00:00:00 in Nepal
  });

  it("crosses month, year and leap-day boundaries", () => {
    assert.equal(todayISO(new Date("2026-12-31T18:30:00Z")), "2027-01-01");
    assert.equal(todayISO(new Date("2026-02-28T18:30:00Z")), "2026-03-01");
    assert.equal(todayISO(new Date("2028-02-28T18:30:00Z")), "2028-02-29");
    assert.equal(todayISO(new Date("2028-02-29T18:30:00Z")), "2028-03-01");
  });

  for (const zone of ZONES) {
    it(`gives the same Nepal date when the browser is set to ${zone}`, () => {
      process.env.TZ = zone;
      assert.equal(todayISO(new Date("2026-12-19T20:00:00Z")), "2026-12-20");
      assert.equal(todayISO(new Date("2026-12-19T12:00:00Z")), "2026-12-19");
    });
  }
});

describe("adding and counting days", () => {
  for (const zone of ZONES) {
    it(`is exact in ${zone}, including daylight-saving weeks`, () => {
      process.env.TZ = zone;
      assert.equal(addDays("2027-03-13", 1), "2027-03-14"); // US clocks go forward 14 March 2027
      assert.equal(addDays("2026-10-24", 2), "2026-10-26"); // Europe clocks go back 25 October 2026
      assert.equal(addDays("2026-09-26", 2), "2026-09-28"); // New Zealand clocks go forward 27 September 2026
      assert.equal(diffInDays("2027-03-13", "2027-03-15"), 2);
      assert.equal(diffInDays("2026-10-24", "2026-10-26"), 2);
      assert.equal(diffInDays("2026-09-26", "2026-09-28"), 2);
      assert.equal(diffInDays("2026-01-01", "2027-01-01"), 365);
    });
  }

  it("handles month ends, year ends and leap years", () => {
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addDays("2027-01-01", -1), "2026-12-31");
    assert.equal(addDays("2028-02-28", 1), "2028-02-29");
    assert.equal(addDays("2027-02-28", 1), "2027-03-01");
    assert.equal(addDays("2026-03-10", 3), "2026-03-13");
    assert.equal(diffInDays("2028-02-28", "2028-03-01"), 2);
    assert.equal(diffInDays("2027-02-28", "2027-03-01"), 1);
  });

  it("counts a trip on one day as 0 days apart, and goes negative backwards", () => {
    assert.equal(diffInDays("2026-12-20", "2026-12-20"), 0);
    assert.equal(diffInDays("2026-12-20", "2026-12-18"), -2);
  });

  it("refuses impossible or badly written dates instead of rolling into the next month", () => {
    assert.equal(addDays("2026-02-31", 1), "");
    assert.equal(addDays("2027-02-29", 1), "");
    assert.equal(addDays("", 1), "");
    assert.equal(addDays("12/11/2026", 1), "");
    assert.equal(diffInDays("2026-02-31", "2026-03-01"), 0);
  });
});

describe("the wizard's date check", () => {
  it("accepts today (in Nepal) and later, and refuses the day before", () => {
    const today = todayISO();
    assert.equal(validateDateRange(today, today).departure, "");
    assert.equal(validateDateRange(addDays(today, 1), addDays(today, 3)).departure, "");
    assert.notEqual(validateDateRange(addDays(today, -1), addDays(today, 2)).departure, "");
  });

  it("needs the return on or after the departure", () => {
    const today = todayISO();
    assert.equal(validateDateRange(addDays(today, 2), addDays(today, 2)).returnDate, "");
    assert.notEqual(validateDateRange(addDays(today, 2), addDays(today, 1)).returnDate, "");
  });

  it("asks for missing dates", () => {
    assert.notEqual(validateDateRange("", "").departure, "");
    assert.notEqual(validateDateRange(todayISO(), "").returnDate, "");
  });
});
