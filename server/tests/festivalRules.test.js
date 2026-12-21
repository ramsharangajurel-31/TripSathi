import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkOccurrence, isRealDate, occurrenceRange } from "../src/utils/festivalRules.js";

const TODAY = "2026-12-20";
const official = (changes = {}) => ({
  year: 2026,
  status: "official",
  startDate: "2026-10-17",
  endDate: "2026-10-23",
  sourceName: "Ministry of Home Affairs, List of Public Holidays 2083 BS",
  checkedOn: "2026-12-20",
  ...changes,
});
const fields = (occurrence) => checkOccurrence(occurrence, TODAY).map((problem) => problem.field);

describe("isRealDate", () => {
  it("accepts real dates and rejects impossible or badly written ones", () => {
    assert.equal(isRealDate("2028-02-29"), true);
    for (const value of ["2027-02-29", "2027-13-01", "2027-02-30", "2027-2-3", "17/10/2026", "", null, undefined, 20261017]) {
      assert.equal(isRealDate(value), false, String(value));
    }
  });
});

describe("checkOccurrence", () => {
  it("accepts a sourced official date range", () => {
    assert.deepEqual(fields(official()), []);
  });

  it("accepts a single day (no end date)", () => {
    assert.deepEqual(fields(official({ endDate: undefined })), []);
  });

  it("needs a named source and a check date for official and calculated dates", () => {
    assert.deepEqual(fields(official({ sourceName: "", checkedOn: undefined })).sort(), ["checkedOn", "sourceName"]);
    assert.ok(fields(official({ status: "calculated", sourceName: undefined })).includes("sourceName"));
  });

  it("lets an approximate date stand without a source", () => {
    assert.deepEqual(fields({ year: 2027, status: "approximate", startDate: "2027-03-01" }), []);
  });

  it("gives an unconfirmed festival no dates", () => {
    assert.deepEqual(fields({ year: 2027, status: "unconfirmed" }), []);
    assert.deepEqual(fields({ year: 2027, status: "unconfirmed", startDate: "2027-03-01" }), ["startDate"]);
  });

  it("needs a start date for every other status", () => {
    assert.ok(fields(official({ startDate: undefined })).includes("startDate"));
  });

  it("rejects impossible dates, and a start date outside the stated year", () => {
    assert.ok(fields(official({ startDate: "2026-02-30" })).includes("startDate"));
    assert.ok(fields(official({ startDate: "2027-01-05", endDate: undefined })).includes("startDate"));
    assert.ok(fields(official({ endDate: "2026-13-01" })).includes("endDate"));
  });

  it("rejects an end date before the start, or a stretch longer than a month", () => {
    assert.ok(fields(official({ endDate: "2026-10-10" })).includes("endDate"));
    assert.ok(fields(official({ startDate: "2026-10-01", endDate: "2026-11-05" })).includes("endDate"));
    assert.deepEqual(fields(official({ startDate: "2026-10-01", endDate: "2026-10-31" })), []);
  });

  it("does not accept a check date in the future (Nepal's today)", () => {
    assert.ok(fields(official({ checkedOn: "2026-12-21" })).includes("checkedOn"));
    assert.deepEqual(fields(official({ checkedOn: "2026-12-20" })), []);
  });

  it("only accepts web addresses as links", () => {
    assert.ok(fields(official({ sourceUrl: "ftp://example.com/x" })).includes("sourceUrl"));
    assert.deepEqual(fields(official({ sourceUrl: "https://example.gov.np/notice" })), []);
  });

  it("an approved date needs the day it was approved, not in the future", () => {
    assert.ok(fields(official({ reviewState: "approved" })).includes("reviewedOn"));
    assert.ok(fields(official({ reviewState: "approved", reviewedOn: "2026-12-30" })).includes("reviewedOn"));
    assert.deepEqual(fields(official({ reviewState: "approved", reviewedOn: "2026-12-20" })), []);
  });

  it("rejects a bad year or status", () => {
    assert.ok(fields(official({ year: 1999 })).includes("year"));
    assert.ok(fields(official({ year: 2026.5 })).includes("year"));
    assert.ok(fields(official({ status: "guess" })).includes("status"));
  });
});

describe("occurrenceRange", () => {
  it("returns the first and last day, or null without dates", () => {
    assert.deepEqual(occurrenceRange({ startDate: "2026-10-17", endDate: "2026-10-23" }), { start: "2026-10-17", end: "2026-10-23" });
    assert.deepEqual(occurrenceRange({ startDate: "2026-11-15" }), { start: "2026-11-15", end: "2026-11-15" });
    assert.equal(occurrenceRange({ status: "unconfirmed" }), null);
    assert.equal(occurrenceRange({ startDate: "2026-02-30" }), null);
  });
});
