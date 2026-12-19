// Reads the free-text "best season" of a destination ("Oct – Nov, Mar – Apr")
// into month numbers, and works out which months a trip's days fall in.

import { addDays } from "../dates.js";
import { MONTH_NAMES } from "./constants.js";

const INDEX = new Map(MONTH_NAMES.map((name, index) => [name.toLowerCase(), index + 1]));
const ALL_YEAR = /^(year[\s-]*round|all[\s-]*year|throughout( the)? year)$/i;

const monthOf = (text) => INDEX.get(text.trim().slice(0, 3).toLowerCase()) ?? null;

/**
 * "Oct – Nov, Mar – Apr" -> Set {10, 11, 3, 4}; "Nov – Mar" wraps the year.
 * Returns null when the text cannot be read (the season is then not judged).
 */
export function parseSeasonMonths(text) {
  if (typeof text !== "string" || text.trim() === "") return null;
  if (ALL_YEAR.test(text.trim())) return new Set(MONTH_NAMES.map((_, index) => index + 1));

  const months = new Set();
  for (const part of text.split(",")) {
    const ends = part.split(/\s*[–—-]\s*/).filter(Boolean);
    if (ends.length === 0 || ends.length > 2) return null;

    const first = monthOf(ends[0]);
    const last = ends.length === 2 ? monthOf(ends[1]) : first;
    if (first === null || last === null) return null;

    for (let month = first; ; month = (month % 12) + 1) {
      months.add(month);
      if (month === last) break;
    }
  }
  return months.size > 0 ? months : null;
}

/** The calendar month (1 to 12) of a trip day. */
export function monthOfDay(trip, day) {
  const date = addDays(trip.departureDate, (day.dayNumber ?? 1) - 1);
  return date ? Number(date.slice(5, 7)) : null;
}

export const monthLabel = (month) => MONTH_NAMES[month - 1] ?? "";

/** Month numbers as a short text: [10, 11, 3] -> "Oct, Nov, Mar". */
export const describeMonths = (months) => [...months].sort((a, b) => a - b).map(monthLabel).join(", ");
