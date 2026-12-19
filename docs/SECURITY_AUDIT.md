# TripSathi — Security Audit (Phase 0)

Audit version: v0.17.0 · Date: 2026-12-19

Method: reading the source, reading the tests, `npm audit`, and checking configuration. **No penetration testing or live attack simulation was done**; that belongs to Phase 16. Ratings: High, Medium, Low, Info.

## 1. Summary

| ID | Finding | Rating |
| --- | --- | --- |
| S1 | Server dependencies with known vulnerabilities (mongoose 9.12.1, mongodb 7.8.0) — **fixed**: installed mongoose 9.13.6, `npm audit` shows 0 | Closed |
| S2 | Password-reset and verification emails cannot be sent in production | High for availability |
| S3 | AI routes are open to visitors; limited by IP address, in memory. **Phase 0.5 lowers visitor limits and adds per-account limits for signed-in users** | Medium to Low |
| S4 | No audit trail for administrator actions; deletes are permanent | Medium |
| S5 | Prompt-injection protection — **now tested** (`ai.hostile.test.js`, `npm run ai:eval`); the model has read-only tools since Phase 7 | Low |
| S6 | Rate limits are in server memory | Low |
| S7 | Third-party services used outside their free-use terms when public | Medium (compliance) |
| S8 | No Content-Security-Policy for the web app itself | Low |
| S9 | No component or end-to-end tests — **partly closed**: route-sweep security tests and 13 client logic tests exist; no browser automation | Low to Medium |
| S10 | Access tokens live 15 minutes; one signing secret | Info |

## 2. Findings

### S1. Vulnerable server dependencies

`npm audit --omit=dev` on the server reports:

| Package | Severity | Advisory |
| --- | --- | --- |
| mongoose 9.0.0 to 9.12.1 | High | `sanitizeProjection` can be bypassed to read fields marked `select: false` (fixed in 9.12.2) |
| mongoose | Moderate | `sanitizeFilter` bypass through internal query operators; `sanitizeProjection` does not strip projection expressions (fixed in 9.12.2) |
| mongodb 7.8.0 | Moderate | OIDC environment confusion (fixed in 7.9.0) |

Exposure in TripSathi is low: the code does not use `sanitizeFilter` or `sanitizeProjection`, and its projections are written by the server, never taken from the request. Update anyway. The client has 0 known vulnerabilities.

Fix: `npm update mongoose mongodb` in `server`, then run the full test suite.

### S2. Email cannot leave the server in production

`services/mailer.js` sends through SMTP only when `SMTP_HOST` is set **and** `nodemailer` is installed. It is not installed and is not listed in `package.json`. Without it, production sends nothing and only logs a warning. Result: password recovery and email verification would silently fail for real users.

Fix: add `nodemailer`, set the `SMTP_*` values, and send a real test email.

### S3. AI routes open to visitors

`POST /api/ai/chat` and `/api/ai/extract` need no sign-in. The limit is 40 requests per hour per IP address. Anyone with many IP addresses, or users behind one shared address, can use up the provider quota or be blocked together. Input and output are bounded, which limits cost per request: a chat request may carry up to 40 messages of 2,000 characters, but the server keeps only the last 12 turns of 1,000 characters each; extraction text is limited to 1,500 characters; replies are capped at roughly 500 to 2,200 tokens.

When `TRUST_PROXY_HOPS` is 0 (the default) and the app sits behind a proxy, every user appears to have the proxy's address. Set it correctly in production.

Options for the owner to decide: keep open with a lower anonymous limit, or require sign-in for chat and keep extraction open on the plan page.

### S4. No admin audit trail

Administrator actions (hide, edit, delete a destination, deactivate or delete a user) are logged only as ordinary request lines, without who changed what. Deleting a destination or a user is permanent and cascades. The master prompt requires an audit trail in Phases 3 and 15.

### S5. Prompt injection

**Update (Phase 16):** 13 offline tests feed hostile text through the real prompt builders and tool runner (see CHANGELOG v0.17.12), and `npm run ai:eval` runs live checks. Passing these does not prove a model can never be tricked. The backend stays authoritative: tools are read-only and arguments are validated.

Original finding:

Controls in place: the model's output is validated before use (`extractRequirements` drops invented places and impossible numbers); chat output is plain text and rendered as text by React (no HTML injection); the model has no tools and no database access; the system prompt says to treat the traveler's text as questions. What is missing: automated tests with hostile inputs, and a documented threat model. Risk is low today because the model cannot act, but it rises sharply when Phase 7 adds tools.

### S6. In-memory rate limits

`express-rate-limit` uses its default memory store. Counters reset on restart and are not shared between server instances. Adequate for one instance.

### S7. Third-party terms

| Service | Use | Concern |
| --- | --- | --- |
| OSRM demo server | Road routes | The demo server is for light, non-commercial use and offers no guarantee |
| Open-Meteo free API | Weather | Free for non-commercial use; a commercial site needs a paid plan |
| OpenStreetMap tiles | Map background | The public tile servers prohibit heavy use; use a tile provider for production |
| Wikidata / Nominatim (scripts only) | Location lookup | Scripts are rate-limited and run by hand |

None of these should be assumed free or unlimited at launch.

### S8. No CSP for the web application

`helmet` sets a strict Content-Security-Policy on API responses only. The React app is served separately (Vite in development), so its pages have no CSP header. Add one at the hosting layer after deployment.

### S9. No automated tests above the API

**Update (Phase 16):** added a sweep of all 110 routes (401 without sign-in, no-store, CORS, headers, body limits), and client logic tests. Still missing: component, end-to-end and accessibility tests (deliberately, to avoid heavy new tools); the browser checklist is the substitute.

The 476 server tests are strong. There are no component, end-to-end, accessibility or AI-evaluation tests.

### S10. Tokens

Access tokens are signed with one HS256 secret (minimum 32 characters, enforced) and last 15 minutes; `tokenVersion` allows immediate revocation. Refresh tokens last 7 days, rotate on every use, and a replayed token ends the whole session. This is a sound design. Key rotation is not supported.

## 3. Controls checked and found sound

| Area | Evidence |
| --- | --- |
| Authentication | Tokens only in httpOnly cookies, never in a response body; bcrypt cost 12 default; equal answer for wrong password and unknown email; timing-equalizing check |
| Sessions | Rotation, replay detection with a short grace window for two tabs, logout clears cookies, password change ends all other sessions |
| Password reset and verification | Single-use, long URL-safe random tokens, only a hash stored, expiry, one email per minute |
| Authorization | Role checked from the database on every request; trips are private to the owner and to people the owner invited (viewer or editor; only the endpoints listed in API_REFERENCE are open to them, the rest stay owner-only: delete, share, versions, planning tools, member management); strangers and administrators get the same 404 as for a missing trip (no existence leak) |
| IDOR | Tested for every trip sub-route (ownership tests across planning, checklist, spending, sharing, versions) |
| Input | Strict Zod schemas reject unknown fields, including attempts to set `role`; request body limited to 250 kB |
| NoSQL injection | Operator-style query parameters are rejected by the validators; user text is escaped before being used in a regular expression |
| CSRF | Cross-origin requests from sites not on the allow-list are refused before any route runs; cookies are `SameSite=lax` by default; no state change uses GET |
| Headers | helmet, `x-powered-by` removed, `Cache-Control: no-store` on account and AI responses |
| Secrets | `.env` and `.env.*` are ignored by git; only `.env.example` is tracked; logger redacts cookies and authorization headers; the AI key is never sent to the browser or logged |
| Uploads | None. Profile images are URLs or paths, validated |
| XSS | No `dangerouslySetInnerHTML` anywhere in the client |
| Sharing | Random 192-bit tokens (24 random bytes), revocable, plan and costs only, no personal notes |

## 4. Recommended order of fixes

1. S1 (update dependencies) and S2 (email) before any public use.
2. S3 decision, S7 provider choices and S8 at deployment time.
3. S4 with the Phase 3 admin audit log.
4. S5 and S9: done in Phases 7 and 16 (see updates above). Remaining before public use: S2 real email test, S7 providers, S8 headers from `docs/DEPLOYMENT_SECURITY.md`, and a new password if the one found in tests was real.
