# TripSathi - Final Project Audit (Phase A)

Date: 2026-12-19 · Scope: read-only audit. No application source was changed.
Companion documents: `FEATURE_VERIFICATION_MATRIX.md`, `UI_UX_AUDIT.md`, `CALENDAR_RELIABILITY_AUDIT.md`, `TOURISM_DATA_QUALITY_AUDIT.md`, `PERFORMANCE_AUDIT.md`, `SECURITY_AND_QUALITY_AUDIT.md`, `FINAL_IMPROVEMENT_ROADMAP.md`.
Older audits that still apply: `PROJECT_AUDIT.md`, `FEATURE_COMPLETION_MATRIX.md` (Phase 0, v0.17.0), `SECURITY_AUDIT.md`, `EVALUATION.md`. This audit does not repeat them; it updates and corrects them.

## 1. Overall condition

The application is feature-rich and the server is well tested. It is **not yet release-ready** because: (a) release tags after v0.17.2 do not exist and the history is one large commit, (b) no browser-level verification has been done for most screens, (c) all catalog costs are estimates, (d) there is no optimization baseline comparison, and (e) there is no deployment configuration.

## 2. Evidence gathered in this audit (measured, not assumed)

| Check | Result |
| --- | --- |
| Git | branch `main`. At the start of the audit 162 files were uncommitted; at 23:10 the owner committed them (`3db8039 "Updated"`). Only these 8 audit documents are untracked. Tags stop at `v0.17.2` (the planned tags v0.17.12 to v0.22.0 and v1.0.0-rc.1 do not exist yet) |
| Server tests (owner's run, earlier today) | 881 tests: 863 pass, 17 failed (all test-code mistakes). Re-run of the 4 affected files: all pass (collaboration 13/13). **A fresh full run has not been done since the fixes.** |
| Client tests (this audit) | 24 of 24 pass |
| Client lint (this audit) | clean |
| `npm audit --omit=dev` (this audit) | server 0 vulnerabilities, client 0 vulnerabilities |
| Secret scan | clean (owner's run earlier today) |
| Production build | succeeds (owner's run earlier today; 76 asset files, 2,045 KB raw, 597 KB gzip) |

## 3. Inventory

| Area | Count / list |
| --- | --- |
| Client components | 184 `.jsx` files; 17 CSS files, 10,751 lines |
| Client tests | **3 files** (24 tests); no component or end-to-end tests |
| Public routes | `/`, `destinations`, `destinations/:slug`, `travel-guide`, `plan`, `shared/:token`, `reset-password`, `verify-email`, `login`, `register`, `forgot-password`, `*` |
| Traveler routes (`/dashboard/...`) | index, `create-trip`, `trips/:tripId`, `saved-trips`, `compare`, `favorites`, `notifications`, `profile` |
| Admin routes (`/admin/...`) | index, `destinations`, `attractions`, `activities`, `users`, `data-sources`, `audit-log`, `ai-usage` |
| Lazy-loaded routes | 28 (route-level code splitting already exists) |
| Server route files | 16; about 132 route handlers |
| Models | 15: Activity, AiUsage, Attraction, AuditLog, Destination, Notification, ProtectedArea, RefreshToken, RiskProfile, RouteLeg, Trip, TripComment, TripInvite, TripVersion, User |
| Server test files | 112 (37 integration, need the `tripsathi_test` database) |
| Catalog | 100 destinations, 302 attractions, 40 activities, 20 protected-area fee records, 32 draft risk profiles, 132 image records |

Pages named in the improvement brief that do **not** exist as separate routes: Features, How it works, FAQ (they are sections of the home page), Calendar page (only a festival month list exists), Collaboration page and Comments (sections inside trip details), Offline trip view (a service-worker copy of the trip page), Trip editing and What-if (inside trip details), Budget optimizer and Scenario comparison (inside trip details and `compare`).

## 4. Findings summary

Severity: Critical / High / Medium / Low. IDs are used across all audit documents.

| ID | Severity | Area | Finding |
| --- | --- | --- | --- |
| G-01 | Low | Version control | All work is now committed (`3db8039`), as one large commit rather than the per-phase commits in `COMMIT_PLAN.md`; release tags after `v0.17.2` are missing. (At the start of this audit 162 files were uncommitted; that was fixed during the audit.) |
| G-02 | High | Tests | Full server suite not re-run since the fixes; client has only 3 test files and no end-to-end tests. |
| G-03 | High | Optimization | No baseline comparison exists. `EVALUATION.md` is a plan with empty result columns. The academic claim cannot yet be defended with measurements. |
| G-04 | High | Production | No Dockerfile, CI, host configuration, monitoring or documented backup and restore. |
| G-05 | Medium | Verification | Journeys 1 to 10 have not been run end to end in a browser (see the verification matrix). |
| G-06 | Medium | Documentation | `FEATURE_COMPLETION_MATRIX.md` still says "476 tests" and "Audit version v0.17.0"; several rows are out of date. |
| G-07 | Low | Repo hygiene | `server/data/backup/` holds three `locations.before-review*.json` files (large) inside the source tree. |

Calendar findings are `C-xx`, data findings `D-xx`, UI findings `U-xx`, performance `P-xx`, security and quality `S-xx` in their own documents.

## 5. Optimization engine (academic readiness)

- **What exists:** rule-based planner, deterministic (same input, same plan, tested); nearest-neighbour destination ordering; a search over 36 fixed combinations (4 stays x 3 transports x 3 paces) for the budget optimizer; a scoring and constraint engine with feasible / less suitable / infeasible classes; hand-calculated scoring tests; a determinism test (100 runs identical).
- **What is missing:** (1) a written mathematical formulation in one place (partly in `SCORING_INTERFACE.md`); (2) baselines (nearest-neighbour only, greedy, budget-first); (3) reproducible datasets; (4) measured distance, time, budget, preference satisfaction, violations, feasibility rate, run time and stability; (5) `OPTIMIZATION_EVALUATION_REPORT.md`.
- **Risk to flag early:** the optimizer searches a small fixed grid, so a fair comparison may show it is **not** better than a greedy baseline on some measures. The report must state whatever is measured.

## 6. Answers requested at the end of Phase A

See `FINAL_IMPROVEMENT_ROADMAP.md` section 1 (summary) and section 3 (order and effort).
