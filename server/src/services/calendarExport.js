// A trip as an iCalendar (.ics) file, so it can be imported into Google,
// Apple or Outlook calendars. Pure: no database. Follows RFC 5545:
//  - lines end with CRLF and are folded at 75 octets
//  - text escapes backslash, semicolon, comma and newlines
//  - all-day events use DATE values, and DTEND is the day AFTER the last day
//  - the UID is stable (trip id + day), so importing again updates, not duplicates
// It holds only what is in the trip. No alarms are added.

import { TIME_SLOTS } from "../constants.js";
import { addDays } from "./planner/dates.js";

const CRLF = "\r\n";
const FOLD_AT = 75;

/** Escapes text values (RFC 5545 section 3.3.11). */
export function escapeText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** Folds one line so no line is longer than 75 octets (counted in UTF-8 bytes). */
export function foldLine(line) {
  if (Buffer.byteLength(line, "utf8") <= FOLD_AT) return line;

  const parts = [];
  let current = "";
  let bytes = 0;
  let limit = FOLD_AT;

  for (const char of line) {
    const size = Buffer.byteLength(char, "utf8");
    if (bytes + size > limit) {
      parts.push(current);
      current = "";
      bytes = 0;
      limit = FOLD_AT - 1; // continuation lines start with one space
    }
    current += char;
    bytes += size;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
}

const compact = (isoDate) => isoDate.replace(/-/g, "");
const stamp = (now) => new Date(now).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

function dayDescription(day) {
  const lines = [];
  for (const slot of TIME_SLOTS) {
    for (const item of day.slots?.[slot] ?? []) lines.push(`${slot[0].toUpperCase()}${slot.slice(1)}: ${item.name}`);
  }
  if (day.notes) lines.push(`Note: ${day.notes}`);
  return lines.join("\n");
}

/**
 * trip: { id, title, departureDate, returnDate, days: [{ dayNumber, destinationId, slots, notes }] }
 * placeName: (slug) => display name
 * Returns the file text.
 */
export function buildIcs(trip, { placeName = (slug) => slug, now = Date.now() } = {}) {
  const id = String(trip.id ?? trip._id);
  const created = stamp(now);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TripSathi//Trip calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];

  const event = (uid, start, lastDay, summary, description) => {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid}@tripsathi`,
      `DTSTAMP:${created}`,
      `DTSTART;VALUE=DATE:${compact(start)}`,
      `DTEND;VALUE=DATE:${compact(addDays(lastDay, 1))}`,
      `SUMMARY:${escapeText(summary)}`
    );
    if (description) lines.push(`DESCRIPTION:${escapeText(description)}`);
    lines.push("TRANSP:TRANSPARENT", "END:VEVENT");
  };

  event(`trip-${id}`, trip.departureDate, trip.returnDate, trip.title, "Planned with TripSathi. Estimates only; check current conditions before you go.");

  for (const day of trip.days ?? []) {
    const date = addDays(trip.departureDate, day.dayNumber - 1);
    if (!date) continue;
    const place = day.destinationId ? placeName(day.destinationId) : "";
    event(`trip-${id}-day-${day.dayNumber}`, date, date, `Day ${day.dayNumber}${place ? `: ${place}` : ""}`, dayDescription(day));
  }

  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join(CRLF) + CRLF;
}

/** A safe file name from the title: letters, digits and dashes only. */
export function icsFileName(title) {
  const base = String(title ?? "trip")
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return `tripsathi-${base || "trip"}.ics`;
}
