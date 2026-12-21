// A destination's "best season" is written as text, e.g. "Oct – Mar" or
// "Mar – May, Oct – Nov". This reads it into months so places can be matched to a month.

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const SHORT = MONTH_NAMES.map((name) => name.slice(0, 3).toLowerCase());

const monthIndex = (text) => SHORT.indexOf(text.trim().slice(0, 3).toLowerCase());

/**
 * The months (0 = January ... 11 = December) covered by a season text, as a Set.
 * A range may cross the new year ("Oct – Mar"). Returns null when the text
 * cannot be read, so such a place is never wrongly called in or out of season.
 */
export function parseSeason(text) {
  if (typeof text !== "string" || text.trim() === "") return null;

  const months = new Set();

  for (const part of text.split(",")) {
    const ends = part.split(/\s*(?:–|—|-|to)\s*/i).filter((piece) => piece.trim() !== "");
    if (ends.length === 0 || ends.length > 2) return null;

    const start = monthIndex(ends[0]);
    const end = ends.length === 2 ? monthIndex(ends[1]) : start;
    if (start < 0 || end < 0) return null;

    for (let month = start; ; month = (month + 1) % 12) {
      months.add(month);
      if (month === end) break;
    }
  }

  return months;
}

/** True when the place's season covers the month; null when its season text cannot be read. */
export function inSeason(seasonText, month) {
  const months = parseSeason(seasonText);
  return months ? months.has(month) : null;
}

/** The current year in Nepal, whatever the visitor's own time zone. */
export function currentYearInNepal(now = new Date()) {
  return Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Asia/Kathmandu" }).format(now));
}

/** The current month in Nepal (0 to 11), whatever the visitor's own time zone. */
export function currentMonthInNepal(now = new Date()) {
  const month = Number(new Intl.DateTimeFormat("en", { month: "numeric", timeZone: "Asia/Kathmandu" }).format(now));
  return month - 1;
}
