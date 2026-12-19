# Release checklist (before tagging v1.0.0)

Tick each line yourself. "Expect" says what a pass looks like. Stop and tell me if anything fails.

| # | Step | Expect | Done |
| --- | --- | --- | --- |
| 1 | If the old Atlas password in `tests/mongoUri.test.js` was real, change it in Atlas and in `server/.env` | Server still connects | |
| 2 | `cd server && npm install && npm test` (needs your Atlas test database) | 0 failures | |
| 3 | `cd client && npm install && npm run lint && npm test` | No lint errors; 13 pass | |
| 4 | `cd client && npm run build` | Build finishes; `dist/` exists | |
| 5 | `cd server && npm run scan:secrets && npm run audit:deps` and `cd client && npm run audit:deps` | "No committed secrets found."; 0 vulnerabilities | |
| 6 | Seed: `npm run seed:catalog`, `seed:activities`, `seed:parks`, `seed:risk`, `seed:routes`, then `npm run data:quality` | No errors; read the quality report | |
| 6b | `npm run seed:catalog -- --update` (adds the Nepali place names and the local-experience tags) | Run twice: second run says unchanged | |
| 7 | `npm run admin:create` | You can sign in as admin | |
| 8 | Set `SMTP_*`, run `node scripts/testMail.js you@example.com` | Message accepted and arrives | |
| 9 | Set AI settings, run `npm run ai:eval` | Read every answer: grounded in the catalog, no invented places, refuses attacks | |
| 10 | Walk through `BROWSER_CHECKLIST.md` (all sections) | Every row passes; write down failures | |
| 11 | Production build served over HTTPS: sign in, plan a trip, go offline, reopen the trip | Read-only copy shows | |
| 12 | `DEPLOYMENT_SECURITY.md` items done on the real host | All ticked | |
| 13 | Fresh clone into a new folder, follow only the README | It runs without help | |
| 14 | Commit and tag as in `COMMIT_PLAN.md` | `git tag` shows the new tag | |
