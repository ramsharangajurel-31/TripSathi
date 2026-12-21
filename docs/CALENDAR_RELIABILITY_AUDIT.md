# TripSathi - Calendar Reliability Audit

Date: 2026-12-19. Read-only. Nothing here has been reproduced in a browser; findings come from reading the code. **I could not find a specific defect that matches "the calendar is unreliable".** I need the symptoms you saw (which screen, which date, what you expected, what you got) before choosing fixes. Until then these are the real risks found.

## 1. What "calendar" means in the code today

| Piece | File | Notes |
| --- | --- | --- |
| Trip date arithmetic (server) | `server/src/services/planner/dates.js` | Dates are `YYYY-MM-DD` strings, calculated in UTC; impossible dates such as 2026-02-31 are rejected; "today" is Nepal (UTC+5:45 fixed offset; Nepal has no daylight saving) |
| iCalendar export | `server/src/services/calendarExport.js` | RFC 5545: CRLF, 75-octet folding, escaping, all-day `DATE` values, `DTEND` is the day after, stable UIDs (`trip-<id>`, `trip-<id>-day-<n>`), no alarms |
| Reminders | `server/src/services/reminders.js`, `reminders.service.js` | Pure rules (7, 3, 1 days and today; packing; readiness; budget). Created when the person opens notifications, not by a scheduled job |
| Readiness date use | `readiness.service.js`, `readiness.calendar.js` | Uses Nepal "today" |
| Festival list | `client/src/data/festivals.js`, `components/common/FestivalCalendar.jsx` | Month list, not a grid; stores usual months only |
| Client date helpers | `client/src/utils/formatDate.js`, `utils/validation.js`, `utils/season.js` | Browser-local time, except `season.js` (Nepal) |

There is **no month grid, no year navigation, no calendar event editing and no reminder calendar screen.** Month/year navigation, event editing and leap-year tests in the brief have nothing to test yet.

## 2. Findings

| ID | Sev | File | Problem | Reproduction | Proposed fix | Testing |
| --- | --- | --- | --- | --- | --- | --- |
| C-01 | Medium | `client/src/utils/formatDate.js:44`, `utils/validation.js:136-141` | **Client and server disagree about "today".** The client uses the browser's local date; the server uses Nepal's. Outside the window where both dates are the same, a departure on "today" is accepted by the client and refused by the server as "in the past" (or the status chip differs). Not an issue for browsers set to Nepal time. | Set the browser/OS time zone to UTC or America/New_York; between 00:00 and 05:45 Nepal time choose today's local date as departure. Expected from code reading; **not yet reproduced** | Add `todayNepal()` on the client (Intl with `Asia/Kathmandu`) and use it for validation, status and "days left" | Unit tests with several `TZ` values; one integration test around midnight |
| C-02 | Low | `client/src/utils/formatDate.js:31-36` | Client parses `"YYYY-MM-DD"` as local midnight and adds days with `setDate`. This is safe for date-only values but is a different method from the server's UTC arithmetic. Results match today, but nothing proves it for DST zones. | - | Replace with UTC arithmetic mirroring `dates.js` so there is one rule | Test across 3 time zones, including a DST change week |
| C-03 | Medium | `calendarExport.js` | The file contains one event for the whole trip **and** one event per day. Calendar apps show both, which can look like duplicated events. UIDs are stable so re-import updates rather than duplicates. | Import the `.ics` into Google Calendar. | Decide with you: whole-trip event only, per-day events only, or keep both and say so | Import into two calendar apps (already listed in `EVALUATION.md`, not done) |
| C-04 | Medium | `reminders.service.js` | Reminders only appear when notifications are opened. A person who does not open the app gets no reminder, and the `.ics` carries no alarm. | Create a trip starting in 3 days; do not open notifications. | Either document it, add `VALARM` to the `.ics`, or add a scheduled job (needs approval) | Unit test for alarms; job test with a fake clock |
| C-05 | High | `client/src/data/festivals.js`, `FestivalCalendar.jsx` | Festival records have **months only**: no year, source, verification date, confidence or status. This follows "never invent dates" but does not meet the required record. Two entries are described as "fixed date" (around 14 January, around 14 April); the Nepali new year and Maghe Sankranti dates should be checked against an official annual calendar. | Open the festival calendar. | Add a data model for festivals with year, date range, source, verified date, status (official / calculated / approximate / unconfirmed); show the status; leave unknown years empty | Data validation tests; UI shows the status |
| C-06 | Medium | `FestivalCalendar.jsx` | Month buttons start at the current Nepal month and wrap after 12 months, without a year. A month 11 steps ahead may be next year; this is not shown. | Open it in December. | Show the year in each button | Unit test of the month list |
| C-07 | Low | Nepali calendar | No Bikram Sambat dates are shown anywhere, so there is nothing to translate or convert. If BS dates are wanted this is new work, not a fix. | - | Ask whether BS display is required | - |
| C-08 | Low | `server/src/services/auditExport.js` | Change-history CSV is labelled "When (UTC)". Correct, but a Nepal reader may expect Nepal time. | Export the CSV. | Add a Nepal-time column or label | Test of the column |

## 2b. Status

| ID | Status |
| --- | --- |
| C-01 | **Fixed 2026-12-20** (client "today" is now the Nepal date; 20 new tests). Not yet checked in a browser set to another time zone. |
| C-02 | **Fixed 2026-12-20** (UTC date arithmetic, tested in six zones). |
| C-03, C-04 | Open: need your decision. |
| C-05, C-06 | C-06 (year on month buttons) fixed 2026-12-19 in the layout update; C-05 (festival data model) built 2026-12-20, see section 2c. |
| C-07, C-08 | Open, low. |

## 3. Things checked and found sound

- Server date parsing rejects impossible dates; leap-day behavior comes from the platform `Date.UTC` check. Existing tests cover moving a trip, inclusive durations and past dates.
- `.ics` uses date-only values (no time zone drift) and counts bytes for folding, so Nepali text is folded safely.
- Nepal "today" on the server uses a fixed +5:45 offset, correct because Nepal has no daylight saving.

## 4. Tests required before any calendar change

Month and year boundaries, leap years and 29 February, trips across month and year ends, one-day trips, several `TZ` values for both client and server helpers, reminder duplicates, `.ics` import into two apps, Nepali text, a 375 px layout.

## 5. Acceptance criteria from the brief that cannot yet be tested

"Month navigation", "calendar event editing" and "mobile calendar layout" have no screen to test. They stay open until you decide whether a real calendar screen is wanted.

## 2c. Festival data model (C-05) — built 2026-12-20

**What exists now**
- New `Festival` collection (`server/src/models/Festival.js`): name, usual months (1 to 12), description, places, visibility, and a list of dated **occurrences**. Each occurrence has year, label, scope, first and last day (date-only text, never a timestamp), status (official / calculated / approximate / unconfirmed), source name and link, "checked on" date, and a review state (pending / approved, with the approval date).
- Rules in `server/src/utils/festivalRules.js`: official and calculated dates need a named source and a check date; an unconfirmed festival has no dates; dates must be real, inside the stated year, in order, at most 31 days long; check and approval dates cannot be in the future (Nepal's today).
- Public `GET /api/festivals`; admin `GET/POST/PATCH /api/admin/festivals` with change history. There is **no delete**: a festival is hidden instead, so dates and sources stay on record.
- The calendar shows exact days, a status badge, the source (linked when there is an address), the "checked on" date and "Awaiting admin check" while pending. A year with no dated entry shows the usual months, marked approximate. A year that has dated entries does not show the festival in months where it does not fall. If the server cannot be reached, the old built-in list is used (all approximate).
- Admin page: Data sources, tab "Festivals".

**What data is in it (read this)**
- 15 festivals, 14 dated entries, all from the Ministry of Home Affairs list of public holidays for 2083 BS (notice dated 2082/11/18, 2 March 2026): Nepali New Year, Buddha Jayanti, Haritalika Teej, Indra Jatra, Ghatasthapana, Dashain holidays (17 to 23 Oct 2026), Tihar holidays (8 to 12 Nov 2026), Chhath, Tamu, Sonam and Gyalpo Lhosar, Maha Shivaratri, Fagu Purnima (hills 21 Mar, Terai 22 Mar 2027).
- **The Gazette PDF itself was not opened** (the tool could not reach that site). The dates were read from published copies of the notice that agree with each other on the AD dates (a law-firm summary and a college site; Tihar's BS days differ by one between sources, the AD days agree). Every entry therefore stays **pending** with a note, until an administrator opens the notice and ticks "I checked this date against the source myself".
- These are **public-holiday** dates, not always the whole festival: Dashain and Tihar are the holiday spans, and Indra Jatra is one day of an eight-day festival. The label on each entry says which.
- Janai Purnima, Tiji, Mani Rimdu, Vivah Panchami and Maghe Sankranti are not in that list, so they have no dated entry and remain approximate. Nothing after 13 April 2027 is dated; the 2084 list is expected around February or March 2027.

**Still open**
- Open the Gazette notice and approve or correct each entry (admin).
- C-03, C-04 remain open (see section 2).
