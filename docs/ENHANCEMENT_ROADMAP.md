# TripSathi — Enhancement Roadmap (Phase 0)

Audit version: v0.17.0 · Date: 2026-12-19

This proposes how to carry out the master prompt's phases for this project. It does not start any work. Each phase will still follow the prompt's process: inspect, propose, wait for approval, implement, test, document, report, stop.

## 1. Principles applied

- Fix what makes the existing product untrustworthy before adding features.
- Build the academic core (optimization and evidence) before the optional modules.
- Do not add booking, payment or a marketplace. The master prompt excludes them unless separately approved, and the earlier plan for eSewa payments conflicts with that. This roadmap leaves it out.
- Never start a module whose data does not exist. A recommendation engine over unverified data would give confident but weak output.

## 2. Proposed order

The master prompt numbers phases 1 to 17. I suggest keeping the numbers and versions but running them in this order, with a short Phase 0.5 first.

| Step | Phase | Why here |
| --- | --- | --- |
| 0.5 | Housekeeping (no new features) | Commit and tag the current state; update mongoose and mongodb; install and test real email; browser pass over the new screens; delete dead code. Removes debts D1, D4, D5, D12 to D14, D24 |
| 1 | Phase 1: Architecture and documentation | Write the architecture, ER diagram, API reference, environment reference. Decide the route-data model (D6) and the scoring module interface (D7) |
| 2 | Phase 3: Tourism data intelligence | Everything later depends on trustworthy data: coordinates, route matrix, confidence, freshness, verification workflow, audit log (D11, D17 to D21) |
| 3 | Phase 4: Advanced optimization | The main technical contribution. Needs the data from step 2 |
| 4 | Phase 5: Feasibility and risk | Uses the constraint engine from step 3 |
| 5 | Phase 6: Weather-aware replanning | Uses steps 3 and 4 |
| 6 | Phase 7: Advanced AI companion | Tools call the services from steps 3 to 5; add usage tracking (D16) and prompt-injection tests |
| 7 | Phase 12: Advanced what-if | Reuses the scoring from step 3 |
| 8 | Phase 13: Trip readiness | Calendar export, readiness score, offline evaluation |
| 9 | Phase 2: Premium UI/UX | Better done once the main screens are final, so the design is applied once |
| 10 | Phase 15: Advanced admin | Analytics for AI usage and data quality exist only after the earlier phases |
| 11 | Phase 16: Security and quality | Includes frontend and end-to-end tests |
| 12 | Phase 17: Production release | After everything else |

Optional modules, to be decided after step 8: Phase 8 (personalization), Phase 9 (group collaboration), Phase 10 (local experiences), Phase 11 (sustainability), Phase 14 (Nepali). Each is large; none is needed for the academic contribution.

Note: running Phase 2 later than its number is a deliberate change to the prompt's order. If you prefer the original order, say so.

## 3. Estimated effort

These are rough, for one developer working with assistance, and are not commitments.

| Phase | Size |
| --- | --- |
| 0.5, 1 | 2 to 4 days |
| 3 | 2 to 3 weeks, much of it data work |
| 4 | 2 to 3 weeks |
| 5, 6 | 1 to 2 weeks each |
| 7 | 2 weeks |
| 12, 13 | 1 to 2 weeks each |
| 2, 15, 16, 17 | 1 to 3 weeks each |
| 8 to 11, 14 | 1 to 3 weeks each, optional |

## 4. Dependencies and costs that need your approval

| Item | Phase | Note |
| --- | --- | --- |
| Email provider (SMTP) | 0.5 | Free tiers exist; check limits |
| Production map tiles and routing | 3, 17 | OSRM demo and public OSM tiles are not for production; paid or self-hosted options |
| Weather API plan | 17 | Open-Meteo free tier is non-commercial |
| LLM provider and budget | 7 | Groq free tier is rate-limited; paid models for better tool use |
| MongoDB Atlas production tier and backups | 17 | Free tier has no backup guarantee |
| Hosting and domain | 17 | Frontend and backend |
| Test database for CI | 16 | Atlas test cluster or in-memory MongoDB |

Nothing above will be bought or enabled without your approval.

## 5. Risks

| Risk | Mitigation |
| --- | --- |
| Data accuracy cannot be fixed by code alone; verified prices and route times need real sources | Phase 3 builds the workflow and records sources; fill in a few provinces first rather than all 100 |
| Optimization results need honest evaluation | Define the test scenarios first; record real measurements; no invented improvements |
| LLM tool use is a new attack surface | Tools are server-side, per-user, read-only first; proposals require confirmation |
| Scope: 17 phases is large for a semester project | Complete 0.5 to 7 well; treat the rest as future work in the report |
| Uncommitted work | Commit and tag in step 0.5 |

## 6. Decisions needed from you

1. Approve this audit, or tell me what to correct.
2. Approve Phase 0.5 (housekeeping) as the first step, or go straight to Phase 1.
3. Confirm the order in section 2, or ask for the original order.
4. Confirm that booking and payment stay out of scope.
5. Which optional modules (8, 9, 10, 11, 14) matter for your evaluation? Nepali (Phase 14) and group collaboration (Phase 9) are the largest.
6. For AI chat: keep open to visitors with a lower limit, or require sign-in (SECURITY_AUDIT.md, S3)?
7. Do you want me to write files directly into the project, as before, or give you complete files to paste yourself? This audit added only new files under `docs/`.

## 7. What the next step would contain if you approve Phase 0.5

- Update `mongoose` and `mongodb`, run the full suite on your machine.
- Install `nodemailer`, add the SMTP section to the environment reference, send a real test email.
- Remove `ai/anthropic.js` and fix the formatting slips (the `console.log` in `mailer.js` is intentional and stays).
- A browser checklist for the screens added recently, at 1440, 1024, 768, 425 and 375 pixels.
- You commit and tag `v0.17.0`.

No work will begin until you approve.
