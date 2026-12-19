# TripSathi — Feature Completion Matrix (Phase 0)

Audit version: v0.17.0 · Date: 2026-12-19

Classes used:

- **Done**: fully implemented and tested.
- **Improve**: implemented but requiring improvement.
- **Partial**: partially implemented.
- **None**: not implemented.
- **Unverified**: implemented but not independently verified.

"Tested" means an automated test exists and passes (476 of 476 on the owner's machine). The frontend has no automated tests, so any frontend-only behaviour is at best **Unverified** unless the owner saw it working.

## 1. The 28 reported features

| # | Reported feature | Class | Evidence and gaps |
| --- | --- | --- | --- |
| 1 | Secure authentication, refresh-token rotation, email verification, password recovery | Improve | Backend fully tested (sign-in, rotation, replay detection, reset, verification). **Emails are not sent in production**: `nodemailer` is not installed and SMTP is not set up |
| 2 | Traveler and administrator roles | Done | Role checks on every request; demotion and deactivation take effect immediately (tested) |
| 3 | Nepal-wide catalog, seven provinces | Improve | All seven provinces present. Every record is a sample estimate; 0 verified. 30 destinations and 198 attractions lack coordinates |
| 4 | 100 destinations, 302 attractions, 40+ activities | Improve | Destinations (100) and attractions (302) confirmed from the seed files and the seeding output. The seed holds 40 hand-written activities for 10 destinations; the rest are derived "Visit ..." activities in the database, whose total was not verified. Derived activities are thin (generated from attraction names and types) |
| 5 | Discovery, search, filtering, favorites | Done | Tested on the server (facets, filters, nearby, search, favorites). UI not automatically tested |
| 6 | Leaflet maps and route visualization | Improve | Works. Uses the public OSRM demo server and free OSM tiles (not for production load). Route map needs sign-in. Missing coordinates limit the maps |
| 7 | Weather forecasting and historical context | Improve | Tested with a stubbed service. Free Open-Meteo tier is non-commercial. No forecast timestamp or confidence is shown to the user |
| 8 | Five-step planning wizard | Unverified | Used by the owner; no automated UI test |
| 9 | Deterministic budget and itinerary generation | Done | Same input always gives the same plan (tested). See gaps in section 2 about route data |
| 10 | Sample cost scenarios with tested totals | Done | Pokhara NPR 36,225, Chitwan 69,300, Kathmandu 36,750, all asserted in tests |
| 11 | Budget trimming and constraint validation | Partial | Budget, dates, travelers, destination availability, season and intensity are enforced. Permits, opening hours and travel-time limits are **warnings only**, not constraints |
| 12 | Trip editing and version history | Done | Edit, snapshots, restore, concurrent-edit detection (tested) |
| 13 | Private sharing and copying | Done | Token links, stop sharing, copy to own account (tested) |
| 14 | What-if scenario planning | Done | Tested with verified figures; original trip never modified |
| 15 | Trip comparison and alternatives | Done | Tested. Alternatives are rule-based swaps, not new optimized plans |
| 16 | Budget optimization | Improve | Tested. Searches 36 fixed combinations (4 stays × 3 transports × 3 paces). Not multi-objective |
| 17 | Packing checklist and spending tracker | Done | Tested |
| 18 | Notifications and reminders | Improve | Tested. Reminders are created only when the user opens notifications; no scheduled job, no email or push |
| 19 | Natural-language requirement extraction | Unverified | Unit tests and a stubbed-provider integration test pass. The connection to Groq was confirmed (HTTP 200); the full "Fill the form" flow has not been confirmed by the owner yet |
| 20 | Nepal tourism AI chatbot | Improve | Seen working with Groq. Single turn of context only from the destination list; does not know the traveler's trip, budget or dates; no tools; open to visitors |
| 21 | Public website and traveler dashboard | Unverified | In daily use by the owner; no automated UI test |
| 22 | Dark mode and responsive mobile navigation | Unverified | Lint-clean and builds. Not checked in a browser by this audit |
| 23 | Separate administrator dashboard | Done | Server side tested (401 for visitors, 403 for travelers); overview totals tested |
| 24 | Destination, attraction, activity, user management | Done | Create, edit, hide/show, delete with cascade, user deactivation (tested) |
| 25 | CSV import and export | Partial | Export on every table. Import only for coordinates |
| 26 | 476 backend tests | Done | Confirmed by the owner's run; 176 re-run independently |
| 27 | Successful frontend production build | Unverified | Confirmed from the owner's build output; not re-run here |
| 28 | Existing documentation | Partial | Root and client README only. No server README, API reference, architecture or user docs |

## 2. Known gaps inside "done" features

| Area | Gap |
| --- | --- |
| Route data | Only 10 destinations have curated costs and distances; 90 use editorial estimates. Only 5 direct road pairs and 5 flights are defined, so most pairs are priced as a trip through Kathmandu (for example Dharan to Janakpur is priced as 550 km + 225 km). Straight-line distance is used only to attach a start position to the nearest place |
| Accommodation, restaurants, transport providers | No such records exist. Costs come from per-day level tables |
| Permits and entry fees | Entry fees exist on some attractions; permits are text warnings |

## 3. The 17 phases of the master prompt

| Phase | Version | What exists today | Status |
| --- | --- | --- | --- |
| 0 Audit | v0.17.0 | This document set | Done once approved |
| 1 Architecture | v0.18.0 | Clean modular backend; central validation and error handling; AI provider abstraction | Mostly present. Missing: architecture docs and diagrams, API docs |
| 2 Premium UI/UX | v0.19.0 | Design tokens, dark mode, many pages, animations | Improved at v0.17.10: AA contrast fixed for 23 token pairs (computed), trip page section bar, design-system document. Not browser-tested; no screen-reader audit |
| 3 Tourism data intelligence | v0.20.0 | `verificationStatus`, `dataSource`, `lastVerifiedAt` on every record; rules that block "verified" without source and date | Partial. Missing: confidence level, validity period, stale and duplicate detection, review workflow, audit trail, freshness indicator; no data for accommodation, restaurants, transport, festivals (festival list is front-end only), permits |
| 4 Advanced optimization | v0.21.0 | Rule-based planner, budget optimizer, nearest-neighbour ordering | Partial. Missing: objective function and weights, hard/soft constraint engine, infeasible-plan classification, TSP/VRP, daily scheduling with opening hours and meals, six alternative plan types, explanations |
| 5 Feasibility and risk | v0.22.0 | Warnings for altitude, permits, season | Partial. No risk classes, no advisories, no road-condition data |
| 6 Weather-aware replanning | v0.23.0 | Weather display; day ratings, suggested moves and swaps, in-app alert (v0.17.6) | Forecast only 16 days ahead; no hourly data, no live advisories; destinations without a location get no weather; no scheduler for alerts |
| 7 Advanced AI companion | v0.24.0 | Chat and extraction; trip-aware chat with six read-only tools, usage log, clear-conversation, prompt-injection tests (v0.17.7) | No server-stored history (by choice); tool use with your real model is untested; no AI-applied edits (by choice) |
| 8 Personalization | v0.19.0 | Saved preferences start new trips; server suggestions with reasons; "Not for me"; assistant uses preferences (opt-out) | Rules are my own choice, not tested on real travellers; no learning from behavior by design; browser checks G12 and the database tests not run |
| 9 Group collaboration | v0.20.0 | Invite by email as viewer or editor, accept or decline, role-based access on chosen endpoints, who-edited in history, comments, shared-trips list | Changes appear on reload (no live editing); no emailed invitations; no expense splitting or voting; database tests and browser checks G13 not run |
| 10 Local experiences | v0.21.0 | Tagged local activities per destination, "Good manners" tips, festival list (front-end data) | 10 of 40 activities tagged by me, unreviewed; no homestay listings; festivals still front-end data; no admin form field for the tag |
| 11 Sustainable tourism | v0.22.0 | Travel-emission estimate per way of travel on every trip, saving tips, responsible-travel list | Indicative only (UK factors, travel between places only); no offsets, scores or green stays |
| 12 Advanced what-if | v0.29.0 | What-if with budget, group, stay, transport, days, intensity, activities, dates and places; risk and indicative emissions in results; 4-scenario board; budget sensitivity (v0.17.8) | Emission factors are UK figures used as a stand-in; no weather in what-if; no AI-chosen scenarios |
| 13 Trip readiness | v0.30.0 | Checklist, spending, print/save as PDF via the browser | Done at v0.17.9: readiness check (status and reasons, no score), .ics calendar export, readiness reminder, read-only offline copy. Not browser-tested here; no offline editing |
| 14 Nepali and i18n | v0.31.0 | Language switch, about 800 Nepali interface texts, Nepali server messages and notifications, Nepali destination names, AI replies in Nepali (v0.18.3) | Machine-drafted, unreviewed; catalog descriptions, FAQ, guide, emails and admin panel English; attraction names and search not Nepali |
| 15 Advanced admin | v0.32.0 | Overview totals, management pages, CSV export | Done at v0.17.11: AI usage page, change-history export and manual prune, system card (in-memory counts), near-duplicate list. Not browser-tested. No persistent error history |
| 16 Security and QA | v0.33.0 | Strong backend security tests | Route-sweep security tests, hostile-AI tests, secret scan, account export and deletion, client logic tests (v0.17.12). No component or end-to-end tests; live AI check and Atlas tests are run by you |
| 17 Production release | v1.0.0 | Health and readiness endpoints, graceful shutdown | Partial. No deployment config, monitoring, backups documented, API docs |
