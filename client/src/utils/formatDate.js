// ==========================================================================
// TripSathi – Date helpers
//
// Trip dates are stored as plain "YYYY-MM-DD" strings, the same format an
// <input type="date"> produces. They are parsed as LOCAL dates (never UTC)
// for display, so a trip on 12 Nov never shifts to 11 Nov because of the time
// zone. Adding days and counting days between dates use UTC arithmetic on the
// date alone, exactly like the server (server/src/services/planner/dates.js),
// so a daylight-saving change in the visitor's time zone can never move a date.
//
// "Today" is today in NEPAL (Asia/Kathmandu), not in the visitor's time zone,
// because the server decides "in the past", "upcoming" and "ongoing" by the
// Nepal date. Nepal has no daylight saving.
// ==========================================================================

const NEPAL_TIME_ZONE = "Asia/Kathmandu";
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const DAY_MS = 24 * 60 * 60 * 1000;

const fullFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const shortFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
});

const weekdayFormatter = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

/** "2026-11-12" -> Date (local midnight), or null when invalid. */
export function parseDate(value) {
  if (!value) return null;
  const date =
    value instanceof Date ? new Date(value.getTime()) : new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Date -> "YYYY-MM-DD" using local time. */
export function toISODate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const nepalDayFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: NEPAL_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's date in Nepal as "YYYY-MM-DD", whatever the visitor's own time zone. */
export function todayISO(now = new Date()) {
  const parts = Object.fromEntries(nepalDayFormatter.formatToParts(now).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** "YYYY-MM-DD" -> milliseconds at UTC midnight, or null when it is not a real date. */
function utcTime(isoDate) {
  const match = ISO_DATE.exec(String(isoDate ?? ""));
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const time = Date.UTC(year, month - 1, day);
  const check = new Date(time);
  const real = check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
  return real ? time : null;
}

/** Adds (or subtracts) whole days to a "YYYY-MM-DD" string. */
export function addDays(isoDate, amount) {
  const time = utcTime(isoDate);
  return time === null ? "" : new Date(time + amount * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function diffInDays(from, to) {
  const start = utcTime(from);
  const end = utcTime(to);
  if (start === null || end === null) return 0;
  return Math.round((end - start) / DAY_MS);
}

/** Days from today until the date (0 = today, negative = in the past). */
export const daysUntil = (isoDate) => diffInDays(todayISO(), isoDate);

/** "12 Nov 2026", or "—" when the value is missing or invalid. */
export function formatDate(value) {
  const date = parseDate(value);
  return date ? fullFormatter.format(date) : "—";
}

/** "Thu, 12 Nov" – used on itinerary day headers. */
export function formatWeekdayDate(value) {
  const date = parseDate(value);
  return date ? weekdayFormatter.format(date) : "—";
}

/** "12 Nov – 15 Nov 2026" (the year is shown once, on the end date). */
export function formatDateRange(start, end) {
  const startDate = parseDate(start);
  const endDate = parseDate(end);
  if (!startDate || !endDate) return "—";
  if (toISODate(startDate) === toISODate(endDate)) return fullFormatter.format(endDate);
  return `${shortFormatter.format(startDate)} – ${fullFormatter.format(endDate)}`;
}

/**
 * Friendly relative time for notifications: "Just now", "5 min ago",
 * "3 h ago", "Yesterday", "4 days ago", then a normal date after a week.
 * Accepts a full ISO timestamp.
 */
export function formatRelativeTime(isoDateTime, now = Date.now()) {
  const time = new Date(isoDateTime).getTime();
  if (Number.isNaN(time)) return "—";

  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 60) return "Just now";

  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;

  const days = Math.round(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;

  return fullFormatter.format(new Date(time));
}