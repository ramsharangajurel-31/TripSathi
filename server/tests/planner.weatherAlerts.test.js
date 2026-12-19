import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { weatherAlertFor } from "../src/services/planner/weather/alerts.js";

const outdoor = { id: "a", name: "Trek", category: "trekking", costPerPerson: 0 };
const indoor = { id: "b", name: "Museum", category: "culture", costPerPerson: 0 };
const day = (dayNumber, ...items) => ({ dayNumber, destinationId: "pokhara", slots: { morning: items, afternoon: [], evening: [] } });
const rating = (dayNumber, date, level, reason = "Heavy rain expected (70 mm).") => ({ dayNumber, date, rating: level, reasons: level === "good" ? [] : [reason] });

const trip = { _id: "t1", days: [day(1, outdoor), day(2, indoor), day(3, outdoor)] };
const today = "2027-03-01";

describe("weather alert for a trip", () => {
  it("alerts for a poor day with an outdoor activity in the next 7 days", () => {
    const alert = weatherAlertFor(trip, [rating(1, "2027-03-02", "poor")], today);
    assert.match(alert.message, /^Day 1 \(2 Mar\): heavy rain expected \(70 mm\)\./);
    assert.match(alert.key, /^weather:t1:2027-03-02:2027-03-02:1$/);
    assert.ok(alert.key.length <= 100);
  });

  it("no alert for a poor day with only indoor activities, or for caution and good days", () => {
    assert.equal(weatherAlertFor(trip, [rating(2, "2027-03-03", "poor")], today), null);
    assert.equal(weatherAlertFor(trip, [rating(1, "2027-03-02", "caution")], today), null);
    assert.equal(weatherAlertFor(trip, [rating(1, "2027-03-02", "good")], today), null);
    assert.equal(weatherAlertFor(trip, [{ dayNumber: 1, date: "2027-03-02", rating: null, reasons: [] }], today), null);
  });

  it("only days from today to today + 7 count", () => {
    assert.ok(weatherAlertFor(trip, [rating(1, "2027-03-01", "poor")], today));
    assert.ok(weatherAlertFor(trip, [rating(1, "2027-03-08", "poor")], today));
    assert.equal(weatherAlertFor(trip, [rating(1, "2027-03-09", "poor")], today), null);
    assert.equal(weatherAlertFor(trip, [rating(1, "2027-02-28", "poor")], today), null);
  });

  it("mentions how many more days are affected, and the key changes with the set of days", () => {
    const one = weatherAlertFor(trip, [rating(1, "2027-03-02", "poor"), rating(3, "2027-03-04", "good")], today);
    const two = weatherAlertFor(trip, [rating(1, "2027-03-02", "poor"), rating(3, "2027-03-04", "poor")], today);
    assert.match(two.message, /and 1 more day:/);
    assert.notEqual(one.key, two.key);
  });
});
