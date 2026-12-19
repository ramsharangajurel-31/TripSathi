# Evaluation guide (for the final-year report)

What can be measured about TripSathi, how, and what is NOT yet measured. Nothing here is a result: it is a plan plus the facts we can already state. Fill the "Result" columns yourself after you run each check.

## 1. What is verified automatically (offline)

At v0.17.9 the offline suite runs 566 tests (565 pass, 1 skipped, 0 fail). They cover the planner, costs, scoring, risk rules, weather rules, what-if, the AI layer (with fake models), reminders, readiness and the .ics format. Integration tests (they need the Atlas test database) were only syntax-checked in the build environment: run `cd server && npm test` and write down the real numbers.

## 2. Accuracy checks you can repeat by hand

| What | How | Result |
| --- | --- | --- |
| Cost of a plan | Pick 3 saved trips. Add up the day costs shown on the page (transport, stay, food, activities) with a calculator; add the 5% miscellaneous buffer (`COST_RULES.miscPercent`; park fees have no buffer) and park fees. Compare with the page total. | |
| Budget rule | Make a trip whose budget is one rupee below its estimated total: it must be "over budget". Equal: it must be fine. | |
| Readiness rules | Each rule is in `server/src/services/readiness.js`. Change one condition in the app (tick all packing items, make the budget too small) and check the label changes as the table in `readiness.test.js` says. | |
| Calendar file | Import the `.ics` into two calendar apps; check dates against the trip dates, including the last day. | |
| Weather | Compare the weather check for 3 days with a second source (for example the national weather service) on the same days. Thresholds other than the IMD rain classes are TripSathi's own choices. | |

## 3. Usability test (suggested)

Five people who have not seen the app. Give each the same three tasks: (1) plan a 4-day trip to Pokhara for 2 people with a given budget; (2) find out why a plan is "less suitable" and fix it; (3) check whether the trip is ready and add it to a calendar. Record time taken, errors, and one sentence of feedback each. Say how you chose the people; do not call five people a representative sample.

| Participant | Task 1 time | Task 2 time | Task 3 time | Errors | Comment |
| --- | --- | --- | --- | --- | --- |

## 4. AI assistant

Limits are fixed (visitors 10 chat and 5 describe-trip per hour per IP; signed-in 60 and 30 per account). The assistant uses read-only tools and never calculates costs. Not measured yet: how often a real model calls the tools correctly, and its answer quality with your real provider. A fair check: ask the same 10 questions about one trip and mark each answer right/wrong against the trip page.

## 5. Offline mode

Run the steps in `docs/BROWSER_CHECKLIST.md`, section G7. It was NOT tested in a real browser during development.

## 6. Limits to state in the report

- Prices, durations and risk profiles are estimates; none is marked `verified` yet.
- Emission factors are UK Government (Defra) 2024 figures used as a stand-in for Nepal.
- Items the traveller confirms in the readiness check are not verified.
- Booking and payments are out of scope; there is no offline editing.
