// Which festivals the calendar shows in a month, and how sure we are of the day.
//
// A festival always has its usual months. Exact days exist only as dated
// "occurrences" that carry a status and a source (see the server's Festival
// model). The rule for a month:
//   - an occurrence that falls in the month  -> shown with its exact days
//   - no dated occurrence at all for that year, and the festival usually falls
//     in this month                            -> shown as "approximate"
//   - the year has dated occurrences, none in this month -> NOT shown (we know
//     where it is that year, and it is not here)
// Dates are date-only text (YYYY-MM-DD), so no time zone can move them.

const pad = (value) => String(value).padStart(2, "0");

/** Server record -> the shape the calendar uses (months become 0 = January). */
export function toCalendarFestival(record) {
  return {
    id: record.slug,
    name: record.name,
    months: (record.months || []).map((month) => month - 1),
    when: record.usualTiming,
    blurb: record.blurb,
    tip: record.tip || "",
    places: record.places || [],
    occurrences: (record.occurrences || []).filter((item) => item.status !== "unconfirmed" && item.startDate),
  };
}

/** A festival from the built-in list (no dated occurrences). */
export const toCalendarFallback = (festival) => ({ ...festival, tip: festival.tip || "", occurrences: [] });

const endOf = (occurrence) => occurrence.endDate || occurrence.startDate;

/** First and last day of a month (month: 0 = January) as YYYY-MM-DD. */
export function monthRange(year, month) {
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return { start: `${year}-${pad(month + 1)}-01`, end: `${year}-${pad(month + 1)}-${pad(lastDay)}` };
}

const overlaps = (occurrence, range) => occurrence.startDate <= range.end && endOf(occurrence) >= range.start;

/**
 * The festivals to show for one month: [{ festival, occurrences }].
 * `occurrences` is empty for an approximate (usual-month) entry.
 */
export function festivalsForMonth(festivals, year, month) {
  const range = monthRange(year, month);
  const wholeYear = { start: `${year}-01-01`, end: `${year}-12-31` };
  const shown = [];

  for (const festival of festivals) {
    const inMonth = festival.occurrences.filter((item) => overlaps(item, range));
    if (inMonth.length > 0) {
      shown.push({ festival, occurrences: [...inMonth].sort((a, b) => a.startDate.localeCompare(b.startDate)) });
    } else if (festival.months.includes(month) && !festival.occurrences.some((item) => overlaps(item, wholeYear))) {
      shown.push({ festival, occurrences: [] });
    }
  }

  // Exact dates first (earliest first), then the approximate ones by name.
  return shown.sort((a, b) => {
    if (a.occurrences.length && b.occurrences.length) return a.occurrences[0].startDate.localeCompare(b.occurrences[0].startDate);
    if (a.occurrences.length !== b.occurrences.length) return b.occurrences.length - a.occurrences.length;
    return a.festival.name.localeCompare(b.festival.name);
  });
}
