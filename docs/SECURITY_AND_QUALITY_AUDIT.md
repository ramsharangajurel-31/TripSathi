# TripSathi - Security, Quality, Integrations and Production Readiness Audit

Date: 2026-12-19. Builds on `SECURITY_AUDIT.md` (still valid for its findings). Items below are new or re-checked now.

## 1. Re-checked in this audit

| Check | Result |
| --- | --- |
| `npm audit --omit=dev` server and client | 0 vulnerabilities each |
| Secret scan | clean (owner's run earlier today) |
| Client lint | clean |
| Server tests | owner's run: 863 of 881 pass; the 17 failures were test mistakes, fixed; the 4 affected files pass on re-run. Full re-run still needed |
| Security tests present | route sweep (401 for every non-public route), CORS origin refusal, security headers, error leakage, oversized body, refresh-token replay, hostile-AI tests, object-level access (strangers and admins get 404 on others' trips), collaboration role checks |

## 2. Findings

| ID | Sev | Module | Problem | Reproduction | Proposed fix | Testing |
| --- | --- | --- | --- | --- | --- | --- |
| S-01 | High | Release | No CI. Tests run only by hand. | - | Add a CI workflow that runs lint, client tests, offline server tests, and (with a test database secret) integration tests | CI run |
| S-02 | High | Production | No deployment configuration, no monitoring, no written backup/restore or rollback procedure. Health and readiness endpoints and graceful shutdown exist. | - | Write `docs/PRODUCTION_GUIDE.md` (config only; no deploying without approval) | Dry-run checklist |
| S-03 | Medium | Rate limits | In-memory store (see P-07). | - | Document | - |
| S-04 | Medium | CORS | Requests with no `Origin` header pass (curl, server to server). This is documented and they still need authentication. | - | Accept and keep documented | Existing tests |
| S-05 | Medium | Email | Mail is sent through SMTP settings in `.env`; whether production mail delivery works has not been verified in this audit. | Run `npm run` mail test script (`scripts/testMail.js`). | Verify with a real address before release | Manual |
| S-06 | Medium | AI | Provider key stays server-side. Limits are fixed (visitors 10/5, signed-in 60/30). Provider data handling and prompt-injection behavior were tested with fake models; live behavior was seen working only. | `npm run ai:eval` | Run the eval against the live model and record the result | `ai:eval` output |
| S-07 | Low | Repo | `server/data/backup/*.json` and `client/dist` are in the working tree (dist is git-ignored). | - | Move or ignore backups | - |
| S-08 | Medium | Client tests | Only 3 test files (24 tests); no end-to-end tests. | - | Add Playwright journeys for the 10 journeys (needs approval for a new dev dependency) | E2E suite |

## 3. External integrations

| Provider | Purpose | Limits / terms (to confirm) | Failure behavior in code | Production fit |
| --- | --- | --- | --- | --- |
| Groq (OpenAI-compatible) | Trip description extraction, chat | Quotas per account; check current plan | Timeout (`env.ai.timeoutMs`); one retry without tools for provider errors (`chat.js`); errors recorded in AI usage | Fit if a paid or sufficient tier is chosen |
| SMTP (nodemailer) | Verification and reset mail | Depends on the mail provider | Failure reported; reset and verify have resend limits | Needs a real provider and a verified sender domain |
| Open-Meteo | Forecast and history | Free tier is non-commercial; check redistribution terms | 16-day window; unavailable service gives a clear status, nothing cached on failure | Needs the commercial plan or another provider for commercial use |
| OSRM public demo | Route lines | Demo server, no guarantee | Timeout; falls back to straight-line estimate flagged as estimate | Not for production; self-host or a paid router |
| OSM public tiles (Leaflet) | Map tiles | Public tile usage policy forbids heavy use | Map degrades | Use a tile provider or self-host |
| Wikimedia Commons | Photos | Licence attribution required | Image fails to load | Self-host (D-06) |
| Google Fonts | Typography | Third-party request | Falls back to system font | Self-host (P-02) |
| MongoDB Atlas | Database | Plan limits; backups depend on the tier | Server readiness endpoint reports the database | Confirm tier, backups and IP allow list |

## 4. Not verified in this audit

Browser-level cookie behavior in production (the code sets `Secure` when `NODE_ENV=production`; the real domain and `SameSite` setting were not tested), HTTPS and domain, real SMTP, live AI behavior, backup restore, and load behavior. None was tested; none should be claimed.
