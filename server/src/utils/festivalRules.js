import { FESTIVAL_DATE_STATUSES } from "../constants.js";
import { diffInDays, todayISO } from "../services/planner/dates.js";

// The rules for ONE dated occurrence of a festival ("Dashain 2026").
// Kept as plain functions so they are easy to test without a database.
//
// The idea: a date is only shown as exact when it comes from a named,
// published source and someone wrote down the day it was checked. Without
// that, a festival has no dated occurrence and the website shows only its
// usual months, marked "approximate".

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const WEB_URL = /^https?:\/\/\S+$/i;

// A festival's dated stretch (Dashain's holidays are 7 days) is never longer than this.
export const MAX_SPAN_DAYS = 31;

/** True only for a real calendar date written as YYYY-MM-DD ("2027-02-30" is not). */
export function isRealDate(value) {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

/**
 * The problems with one occurrence, as [{ field, message }]. Empty = valid.
 * `today` is Nepal's date, so "checked on" cannot be in the future.
 */
export function checkOccurrence(occurrence, today = todayISO()) {
  const problems = [];
  const add = (field, message) => problems.push({ field, message });
  const { year, status, startDate, endDate, sourceName, sourceUrl, checkedOn, reviewState, reviewedOn } = occurrence ?? {};

  if (!Number.isInteger(year) || year < 2000 || year > 2100) add("year", "The year must be a whole number from 2000 to 2100.");
  if (!FESTIVAL_DATE_STATUSES.includes(status)) add("status", "Choose a date status.");

  if (status === "unconfirmed") {
    if (startDate || endDate) add("startDate", "An unconfirmed festival has no dates yet. Remove them, or change the status.");
  } else {
    if (!startDate) add("startDate", "A dated festival needs a start date.");
    else if (!isRealDate(startDate)) add("startDate", "The start date must be a real date written as YYYY-MM-DD.");
    else if (Number(startDate.slice(0, 4)) !== year) add("startDate", "The start date must fall in the stated year.");

    if (endDate) {
      if (!isRealDate(endDate)) add("endDate", "The end date must be a real date written as YYYY-MM-DD.");
      else if (isRealDate(startDate)) {
        const span = diffInDays(startDate, endDate);
        if (span < 0) add("endDate", "The end date cannot be before the start date.");
        else if (span >= MAX_SPAN_DAYS) add("endDate", `A festival stretch can be at most ${MAX_SPAN_DAYS} days.`);
      }
    }
  }

  // Exact dates need a named source and the day somebody checked it.
  if (status === "official" || status === "calculated") {
    if (!sourceName) add("sourceName", "An official or calculated date needs a named source.");
    if (!checkedOn) add("checkedOn", "An official or calculated date needs the day it was checked.");
  }

  if (sourceUrl && !WEB_URL.test(sourceUrl)) add("sourceUrl", "The source link must start with http:// or https://.");
  if (checkedOn) {
    if (!isRealDate(checkedOn)) add("checkedOn", "The check date must be a real date written as YYYY-MM-DD.");
    else if (checkedOn > today) add("checkedOn", "The check date cannot be in the future.");
  }

  if (reviewState === "approved") {
    if (!reviewedOn) add("reviewedOn", "An approved date needs the day it was approved.");
    else if (!isRealDate(reviewedOn)) add("reviewedOn", "The approval date must be a real date written as YYYY-MM-DD.");
    else if (reviewedOn > today) add("reviewedOn", "The approval date cannot be in the future.");
  }

  return problems;
}

/** The first and last day (YYYY-MM-DD) an occurrence covers, or null when it has no dates. */
export function occurrenceRange(occurrence) {
  if (!occurrence?.startDate || !isRealDate(occurrence.startDate)) return null;
  const end = occurrence.endDate && isRealDate(occurrence.endDate) ? occurrence.endDate : occurrence.startDate;
  return { start: occurrence.startDate, end };
}
