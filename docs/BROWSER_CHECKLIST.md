# TripSathi — Browser Checklist (Phase 0.5)

Why this exists: the frontend has no automated tests, so the screens added recently were checked only by lint and build. This list is the manual check. It takes about 45 minutes.

## How to run it

1. In `server`: `npm run dev`. In `client`: `npm run dev`. Open `http://localhost:5173`.
2. Open Chrome DevTools (F12), then the device toolbar (Ctrl+Shift+M).
3. Repeat each section at these widths: **1440, 1024, 768, 425, 375** pixels.
4. Keep the Console tab open. Any red error is a finding, even if the page looks fine. (A red `401` on `/api/auth/me` while signed out is normal.)
5. Mark each line **Pass**, **Fail** or **n/a**, and write what you saw for each Fail. Screenshot every Fail.

## A. Every page, every width

| Check | Pass? |
| --- | --- |
| No sideways scrolling (the page never wider than the screen) | |
| Text is readable; nothing overlaps or is cut off | |
| Buttons and links are big enough to tap (about 44 px) at 425 and 375 | |
| Images load; no broken-image icons | |
| Press Tab repeatedly: a visible focus outline moves in a sensible order | |

## B. Dark mode (toggle in the navbar, also in the dashboard and admin navbars)

| Check | Pass? |
| --- | --- |
| Toggle switches the whole page at once; reload keeps the choice | |
| No white flash on reload in dark mode | |
| Check each page: Home, Destinations, a destination page, Plan a trip (all 5 steps), trip results, Dashboard, Saved trips, Notifications, Profile, Admin overview, one admin table | |
| No text that is hard to read (dark on dark, light on light), including inputs, dropdowns, modals, toasts and the map popups | |
| Charts (dashboard and admin) are readable | |
| Print preview of a trip (Ctrl+P) is still black on white | |

## C. Phone tab bar (public site and traveler area, widths 768 and below)

| Check | Pass? |
| --- | --- |
| Bar shows at the bottom; the admin panel does not show it | |
| The active tab is highlighted; each tab goes to the right page | |
| It never covers the last button or form field on a page (scroll to the bottom) | |
| Modals and toasts appear above it | |
| The Ask chat button is not hidden behind it | |

## D. Festival calendar (Home and Dashboard)

| Check | Pass? |
| --- | --- |
| Shows the current month's festivals first | |
| Place links go to the right destination page | |
| Review `client/src/data/festivals.js`: are the months right for 2027? (festival dates move each year) | |
| Dashboard card has normal spacing from its neighbours | |

## E. Plan a trip, with and without AI

| Check | Pass? |
| --- | --- |
| **Describe your trip** box appears on step 1 only when an AI key is set | |
| Try: "4 days in Pokhara for 2 people, budget 40000, love lakes and food". The form fills in; invented places are not added | |
| Try nonsense ("asdf"): you get a friendly message, not a crash | |
| Visitor limit: ask 6 describe-trip requests while signed out; the 6th shows a message that suggests signing in | |
| Signed in: the same test allows more (up to 30 per hour) | |
| Ask chat: open, send "Hello"; it greets back without costs. Send "Best time for Pokhara?"; the place chip opens the destination | |
| Ask chat never shows asterisks (`**`) | |
| Without a key (empty `AI_API_KEY`, restart): the AI box and chat button are hidden | |

## F. Trip results and the budget optimizer

| Check | Pass? |
| --- | --- |
| The optimizer card shows above "Alternatives" on a saved trip | |
| It shows best value, closest to budget and cheapest, with the saving | |
| "Use this plan (makes a copy)" creates a new trip and leaves the original unchanged | |
| An over-budget trip shows what to change; a very low budget says plainly that nothing fits | |
| The map and route section loads; with no signed-in user the route map explains that sign-in is needed | |

## G. Admin (sign in as an administrator)

| Check | Pass? |
| --- | --- |
| Attractions and Destinations: tick rows, "Select all matching rows", then Hide and Show; counts in the table update | |
| Import locations: use `server/data/seed/missing-locations-attractions.csv` with 2 or 3 rows filled in. The preview lists them; a swapped latitude/longitude is flagged and not saved | |
| After importing, the places appear on the map | |
| Export CSV from each table downloads a readable file | |
| Activities page: the total shows how many activities exist (write it down: the audit could not read it) | |

## H. Quick keyboard and screen-reader pass (one page each: Home, Plan a trip, a trip page)

| Check | Pass? |
| --- | --- |
| Every button and link can be reached and used with the keyboard only | |
| Modals trap focus and close with Escape | |
| Images that carry meaning have alt text; decorative ones do not announce themselves | |
| Turn on "Reduce motion" in your operating system: the reveal animations stop | |

## Record of the run

| Item | Value |
| --- | --- |
| Date | |
| Browser and version | |
| Number of Fails | |
| Notes | |
