# TripSathi - Feature Verification Matrix

Date: 2026-12-19. "Server tested" means an automated test exists and passed in the owner's run. "Browser verified" means a person used it in a real browser; **none of the rows below has browser evidence from this audit**, so that column only repeats what the owner has told us.

## 1. Features

| Area | Server tested | Client tested | Browser verified | Class |
| --- | --- | --- | --- | --- |
| Registration, login, refresh rotation, reset, email verification | Yes (integration) | No | Owner uses daily | Server: Done. UI: Unverified |
| Roles and admin access | Yes (route sweep, 401/403) | No | Unknown | Done |
| Catalog search, filters, favorites | Yes | No | Owner uses | Done / Unverified UI |
| Planning wizard and generation | Yes (planner, API) | Logic only | Owner uses | Unverified UI |
| Costs, budget trimming | Yes (hand-calculated) | No | - | Done (estimates only) |
| Trip edit, versions, restore, sharing by link | Yes | No | - | Done |
| What-if, board, sensitivity, compare, alternatives | Yes | No | - | Done |
| Risk, feasibility, scoring | Yes | No | - | Done (profiles are drafts) |
| Weather check and replanning | Yes (stubbed provider) | No | - | Improve (free-tier terms) |
| Readiness, calendar export (.ics) | Yes | No | - | Done (see calendar audit) |
| AI extraction and trip-aware chat | Yes (fake model) + prior live check | No | Seen working | Unverified end to end |
| Personalization | Yes | 1 test file | No | Unverified |
| Collaboration (invite, roles, comments) | Yes (13/13 today) | No | No | Server Done, UI Unverified |
| Local experiences, sustainability | Yes (offline) | No | No | Unverified |
| Nepali language | Dictionary tests (every literal has an entry) | Yes | No | Machine-drafted, unreviewed |
| Admin tools, audit, AI usage, data quality | Yes | No | No | Done / Unverified UI |
| Account export and deletion | Yes | No | No | Done |
| Offline read-only trip copy | No | No | **Not tested in a browser** | Unverified |

## 2. Journeys (section 11 of the brief)

Result column = what this audit can honestly say. "Parts covered" = integration tests that exercise the server side of the steps.

| # | Journey | Parts covered by automated tests | Executed end to end | Result |
| --- | --- | --- | --- | --- |
| 1 | New traveler | Register, verify, login, preferences, create and save trip | No | Not verified |
| 2 | AI trip planning | Extraction with a stub provider, planner, feasibility | No | Not verified |
| 3 | Trip management | Edit, versions, restore, `.ics` export | No | Not verified |
| 4 | Collaboration | Invite, accept, viewer/editor checks, comments, history, removal (13 of 13 pass) | No | Server verified, UI not |
| 5 | Calendar | `.ics` content, readiness, reminders (unit) | No | Not verified; see `CALENDAR_RELIABILITY_AUDIT.md` |
| 6 | Weather | Rating, proposals, apply, alert (stubbed provider) | No | Not verified with a live forecast |
| 7 | Administration | System card, export, data quality, admin routes | No | Not verified |
| 8 | Account management | Profile, password, session end, export, deletion | No | Server verified |
| 9 | Nepali language | Dictionary completeness only | No | Not verified |
| 10 | Mobile traveler | None | No | Not verified |

Each journey will get preconditions, steps, expected and actual behavior and evidence once approved (Phase G).
