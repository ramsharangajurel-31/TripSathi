import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildIcs, escapeText, foldLine, icsFileName } from "../src/services/calendarExport.js";

const NOW = Date.UTC(2027, 0, 2, 3, 4, 5);
const trip = {
  id: "abc123",
  title: "Pokhara, Lakes; & Hills",
  departureDate: "2027-03-20",
  returnDate: "2027-03-21",
  days: [
    { dayNumber: 1, destinationId: "pokhara", slots: { morning: [{ name: "Phewa Lake boating" }], afternoon: [{ name: "World Peace Pagoda" }], evening: [] }, notes: "Bring cash, a hat" },
    { dayNumber: 2, destinationId: "pokhara", slots: { morning: [], afternoon: [], evening: [{ name: "Lakeside dinner" }] } },
  ],
};
const make = () => buildIcs(trip, { placeName: (slug) => ({ pokhara: "Pokhara" })[slug] ?? slug, now: NOW });
const unfold = (text) => text.replace(/\r\n /g, "");

describe("calendar export (.ics)", () => {
  it("uses CRLF line endings and a valid wrapper", () => {
    const text = make();
    assert.ok(text.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
    assert.ok(text.endsWith("END:VCALENDAR\r\n"));
    assert.ok(!/[^\r]\n/.test(text), "no bare LF");
    assert.equal((text.match(/BEGIN:VEVENT/g) || []).length, 3);
    assert.equal((text.match(/END:VEVENT/g) || []).length, 3);
  });

  it("makes all-day events whose end date is the day AFTER the last day", () => {
    const text = make();
    assert.match(text, /DTSTART;VALUE=DATE:20270320\r\nDTEND;VALUE=DATE:20270322\r\n/); // whole trip
    assert.match(text, /DTSTART;VALUE=DATE:20270320\r\nDTEND;VALUE=DATE:20270321\r\n/); // day 1
    assert.match(text, /DTSTART;VALUE=DATE:20270321\r\nDTEND;VALUE=DATE:20270322\r\n/); // day 2
  });

  it("has stable, unique UIDs and a fixed DTSTAMP from the clock given", () => {
    const text = make();
    assert.equal(text, make());
    const uids = [...text.matchAll(/UID:(.+)\r\n/g)].map((match) => match[1]);
    assert.deepEqual(uids, ["trip-abc123@tripsathi", "trip-abc123-day-1@tripsathi", "trip-abc123-day-2@tripsathi"]);
    assert.match(text, /DTSTAMP:20270102T030405Z/);
  });

  it("escapes commas, semicolons, backslashes and newlines", () => {
    assert.equal(escapeText("a,b;c\\d\ne"), "a\\,b\\;c\\\\d\\ne");
    const text = unfold(make());
    assert.match(text, /SUMMARY:Pokhara\\, Lakes\\; & Hills\r\n/);
    assert.match(text, /DESCRIPTION:Morning: Phewa Lake boating\\nAfternoon: World Peace Pagoda\\nNote: Bring cash\\, a hat\r\n/);
  });

  it("names each day with its place and lists its activities", () => {
    const text = make();
    assert.match(text, /SUMMARY:Day 1: Pokhara\r\n/);
    assert.match(text, /DESCRIPTION:Evening: Lakeside dinner\r\n/);
  });

  it("adds no alarms and no personal details", () => {
    const text = make();
    assert.ok(!text.includes("VALARM"));
    assert.ok(!/ATTENDEE|ORGANIZER|@gmail/.test(text));
  });

  it("folds long lines at 75 octets and never splits a character", () => {
    const long = `SUMMARY:${"नेपाल".repeat(30)}`;
    const folded = foldLine(long);
    for (const line of folded.split("\r\n")) assert.ok(Buffer.byteLength(line, "utf8") <= 75, line);
    assert.equal(folded.split("\r\n").map((part, index) => (index ? part.slice(1) : part)).join(""), long);
    assert.equal(foldLine("short"), "short");
  });

  it("makes a safe file name", () => {
    assert.equal(icsFileName("Pokhara, Lakes; & Hills"), "tripsathi-Pokhara-Lakes-Hills.ics");
    assert.equal(icsFileName("../../etc/passwd"), "tripsathi-etc-passwd.ics");
    assert.equal(icsFileName("   "), "tripsathi-trip.ics");
    assert.equal(icsFileName("नेपाल"), "tripsathi-trip.ics");
  });
});
