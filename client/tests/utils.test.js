import assert from "node:assert/strict";
import { describe, it } from "node:test";

import classNames from "../src/utils/classNames.js";
import { parseCsv, toCsv } from "../src/utils/csv.js";
import { fitLabel, describeFitChange, riskLabel } from "../src/utils/fitLabels.js";
import formatCurrency from "../src/utils/formatCurrency.js";
import { addDays, diffInDays, formatDate, parseDate } from "../src/utils/formatDate.js";
import getInitials from "../src/utils/getInitials.js";
import { inSeason, parseSeason } from "../src/utils/season.js";
import { buildEditBody, toTripBody } from "../src/utils/tripPayload.js";

describe("csv", () => {
  const columns = [
    { label: "Name", value: (row) => row.name },
    { label: "Note", value: (row) => row.note },
  ];

  it("quotes commas and quotes, flattens newlines and blocks formulas", () => {
    const text = toCsv([{ name: 'Lake, "Phewa"', note: "a\nb" }, { name: "=SUM(A1)", note: "+cmd" }, { name: "-5", note: "@x" }], columns);
    const lines = text.split("\r\n");
    assert.equal(lines[0], "Name,Note");
    assert.equal(lines[1], '"Lake, ""Phewa""",a b');
    assert.equal(lines[2], "'=SUM(A1),'+cmd");
    assert.equal(lines[3], "-5,'@x");
  });

  it("reads back what it wrote (quotes, commas, CRLF, BOM)", () => {
    const rows = [{ name: 'A, "B"', note: "line" }, { name: "C", note: "" }];
    assert.deepEqual(parseCsv(`\uFEFF${toCsv(rows, columns)}`), [["Name", "Note"], ['A, "B"', "line"], ["C", ""]]);
  });
});

describe("formatCurrency", () => {
  it("uses lakh grouping and a dash for bad values", () => {
    assert.equal(formatCurrency(125000), "NPR 1,25,000");
    assert.equal(formatCurrency(40000), "NPR 40,000");
    assert.equal(formatCurrency(1234.6), "NPR 1,235");
    assert.equal(formatCurrency(5000, { withSymbol: false }), "5,000");
    assert.equal(formatCurrency(null), "—");
    assert.equal(formatCurrency(undefined), "—");
    assert.equal(formatCurrency("abc"), "—");
    assert.equal(formatCurrency(NaN), "—");
  });
});

describe("dates", () => {
  it("adds days across month and year ends, and counts them back", () => {
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addDays("2027-03-01", -1), "2027-02-28");
    assert.equal(addDays("2028-02-28", 1), "2028-02-29"); // leap year
    assert.equal(addDays("nonsense", 1), "");
    assert.equal(diffInDays("2027-03-10", "2027-03-20"), 10);
    assert.equal(diffInDays("2027-03-20", "2027-03-10"), -10);
    assert.equal(diffInDays("x", "2027-03-10"), 0);
  });

  it("rejects impossible input and shows a dash", () => {
    assert.equal(parseDate(""), null);
    assert.equal(parseDate("not a date"), null);
    assert.equal(formatDate("not a date"), "—");
    assert.match(formatDate("2027-03-10"), /10 Mar 2027/);
  });
});

describe("season text", () => {
  it("reads ranges, lists and ranges that cross the new year", () => {
    assert.deepEqual([...parseSeason("Oct – Nov")].sort((a, b) => a - b), [9, 10]);
    assert.deepEqual([...parseSeason("Oct – Mar")].sort((a, b) => a - b), [0, 1, 2, 9, 10, 11]);
    assert.deepEqual([...parseSeason("Mar-May, Oct-Nov")].sort((a, b) => a - b), [2, 3, 4, 9, 10]);
    assert.equal(inSeason("Oct – Mar", 0), true);
    assert.equal(inSeason("Oct – Mar", 6), false);
  });

  it("returns null (unknown) for text it cannot read, never a wrong yes or no", () => {
    assert.equal(parseSeason(""), null);
    assert.equal(parseSeason("all year round"), null);
    assert.equal(inSeason("when it feels right", 3), null);
  });
});

describe("small helpers", () => {
  it("joins class names and makes initials", () => {
    assert.equal(classNames("btn", false, null, "is-on", undefined, "sm"), "btn is-on sm");
    assert.equal(getInitials("Ram Sharan Gajurel"), "RG");
    assert.equal(getInitials("sita"), "S");
    assert.equal(getInitials("   "), "?");
    assert.equal(getInitials(undefined), "?");
  });

  it("names fit and risk classes in plain words, never a number", () => {
    assert.equal(fitLabel("feasible").text, "Works well");
    assert.equal(fitLabel("infeasible").variant, "danger");
    assert.equal(fitLabel("nonsense").text, "Not rated");
    assert.equal(riskLabel("nonsense").text, "Not rated");
    assert.equal(describeFitChange({ classification: "feasible", score: 80 }, { classification: "less-suitable", score: 50 }), "Works well to Less suitable");
    assert.match(describeFitChange({ classification: "feasible", score: 60 }, { classification: "feasible", score: 60.2 }), /about the same/);
  });
});

describe("what the client sends to the server", () => {
  const trip = () => ({
    version: 3,
    title: "Pokhara",
    departureDate: "2027-03-10",
    notes: "",
    travelers: { adults: 2, children: 0 },
    budget: { total: 50000 },
    days: [{ id: "d1", notes: "", slots: { morning: [{ id: "i1", activityId: "a", name: "Boating", category: "nature", costPerPerson: 500 }], afternoon: [], evening: [] } }],
  });

  it("builds a new trip body with numbers as numbers and trimmed text", () => {
    const body = toTripBody({ startingLocation: "Kathmandu", destinationIds: ["pokhara"], departureDate: "2027-03-10", returnDate: "2027-03-12", adults: "2", children: "", budgetTotal: "50000", budgetCategory: "standard", interests: ["nature"], preferences: { pace: "relaxed" }, description: "  hi  ", notes: " " });
    assert.equal(body.adults, 2);
    assert.equal(body.children, 0);
    assert.equal(body.budgetTotal, 50000);
    assert.equal(body.description, "hi");
    assert.equal(body.notes, "");
    assert.equal(body.preferences.special, "");
  });

  it("sends nothing when nothing changed", () => {
    assert.equal(buildEditBody(trip(), trip()), null);
  });

  it("sends only what changed, with the version it was based on", () => {
    const after = trip();
    after.title = "Pokhara trip";
    after.budget.total = 60000;
    assert.deepEqual(buildEditBody(trip(), after), { baseVersion: 3, title: "Pokhara trip", budgetTotal: 60000 });
  });

  it("sends a changed day in full and leaves other days as ids only", () => {
    const before = trip();
    before.days.push({ id: "d2", notes: "", slots: { morning: [], afternoon: [], evening: [] } });
    const after = structuredClone(before);
    after.days[1].slots.evening.push({ id: "new-1", name: "Dinner", category: "food", costPerPerson: 800 });

    const body = buildEditBody(before, after);
    assert.deepEqual(body.days[0], { id: "d1" });
    assert.equal(body.days[1].slots.evening[0].name, "Dinner");
    assert.equal("id" in body.days[1].slots.evening[0], false, "an activity the server has not seen gets its id from the server");
  });
});
