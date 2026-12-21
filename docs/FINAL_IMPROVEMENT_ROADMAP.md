# TripSathi - Final Improvement Roadmap

Date: 2026-12-19. Effort figures are **my estimates** of work time, not measurements. They exclude your own review and any waiting for outside data.

## 1. Summary

| Question | Answer |
| --- | --- |
| Overall condition | Strong server and tests; thin client verification; estimates throughout; committed but untagged; not deployable yet |
| Working | Auth, catalog, planner, costs (as estimates), versions, sharing, what-if, scoring, risk rules, weather replanning, readiness, `.ics`, AI layer, collaboration (server), admin tools, account export/deletion |
| Implemented but unverified | All browser behavior; offline copy; Nepali text; mobile layout; live AI, weather, mail |
| Genuinely broken | Nothing found that is certainly broken. Two real risks: client/server "today" mismatch outside Nepal time (C-01) and festival records without year or source (C-05) |
| Needs improvement | Cost transparency (D-02, D-03), image handling (D-06, P-03), fonts (P-02), CI and production configuration (S-01, S-02) |
| Data that cannot be trusted as fact | All catalog costs and durations, 32 risk profiles, the 20 park fees until checked, festival timing, image licences until attribution is checked |
| Screens needing redesign | Unknown until the visual pass (U-01); candidates are trip details, dashboard, explore and home |
| Calendar root causes | No defect reproduced. Risks: C-01 (time zone), C-03 (trip event plus day events), C-04 (reminders only on open), C-05 (festival data) |
| Performance bottlenecks | Not measured. Likely candidates: external fonts and 1280 px hotlinked images |
| Critical security and deployment gaps | No Critical security finding. Deployment: no CI, no host configuration, no monitoring, no restore procedure, demo-grade map and routing services |

## 2. Dependencies between steps

Commit first. Calendar and data work come before UI polish because the screens must show what the data model can support.

## 3. Recommended order and estimates

| Step | Phase | What | Needs your approval | Estimate |
| --- | --- | --- | --- | --- |
| 0 | - | Work is committed (`3db8039`). Run the full server suite once more and create the release tags (your action, per `COMMIT_PLAN.md`) | Yes (you do it) | 30 minutes of yours plus a 10-minute test run |
| 1 | C | Calendar: tell me the symptoms; fix C-01 and C-02 (one Nepal-date rule, tests across time zones); decide C-03 and C-04 | Yes | 0.5 to 1 day |
| 2 | C | Festival data model with year, source, status (C-05, C-06); only dates from a published source | Yes | 1 day, plus research time for the sources |
| 3 | D | Provenance fields (D-02) and cost status and ranges (D-03); admin review workflow; UI status chips (U-02) | Yes (changes business logic and the schema) | 3 to 4 days |
| 4 | D | Check 20 park fees and top destinations against official sources (D-04, D-05) | Yes; mostly your or a reviewer's time | 1 to 2 days |
| 5 | F | Baseline measurements (P-01, P-05), then fonts and images (P-02, P-03) | Yes | 1.5 days |
| 6 | E | Optimization baselines, datasets, measurements, `OPTIMIZATION_EVALUATION_REPORT.md` | Yes | 2 to 3 days |
| 7 | B | Visual pass at six widths, shared components, accessibility pass, Nepali overflow | Yes | 4 to 6 days |
| 8 | G | End-to-end journeys, Playwright for the 10 journeys | Yes (new dev dependency) | 3 days |
| 9 | I, J | Integration decisions (tiles, routing, weather terms), CI, production guide, backup and rollback notes | Yes; any paid service needs separate approval | 2 days |
| 10 | K | Academic documentation (diagrams, test results, limitations) | Yes | 3 days |

Total at these estimates: about 22 to 28 working days. The step you most control is 4 and 10, which depend on outside sources and on your report format.

## 4. Known limitations to keep in the final report

Estimates not prices; free-tier services; no booking or payment; machine-drafted Nepali; indicative emissions with UK factors; rule-based AI companion that does not calculate; no live fares.
