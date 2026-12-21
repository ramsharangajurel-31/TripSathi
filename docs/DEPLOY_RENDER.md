# Deploying TripSathi on Render (free tier, staging first)

Status: **written from the code and Render's public documentation. Nothing here has been tried on a real Render account.** Tick each step yourself and write down anything that differs.

## What you will have

| Part | Render service | Notes |
| --- | --- | --- |
| Server (`server/`) | Web Service, Free | Node. Sleeps after 15 idle minutes; the first request afterwards takes about a minute |
| Client (`client/`) | Static Site | Serves the `dist/` folder from `npm run build` |
| Database | MongoDB Atlas (already yours) | Use a **production** database name, not the `_test` one |

The client calls `/api/...` on its own address (see `client/vite.config.js`). In production the static site must forward `/api/*` to the server, so the browser sees one site and the login cookies keep working with the current settings (`COOKIE_SAMESITE=lax`). Render does this with a **rewrite rule** on the static site.

Known cost of the rewrite: a Render community post reports API calls being slower through a static-site rewrite than when called directly. Measure it; if it hurts, the alternative is to serve the built client from the server itself (needs a small code change, not done).

## Before you start (on your PC)

1. `server`: `npm test` shows 0 failures (last run: 912 pass, 0 fail, 1 skipped).
2. `client`: `npm run lint`, `npm test`, `npm run build` all succeed.
3. `npm run scan:secrets` and `npm run audit:deps` in `server`, and `npm run audit:deps` in `client`.
4. Everything is committed and pushed to GitHub by you (Render deploys from a repository).
5. In Atlas: create a production database user, and under Network Access allow Render to connect. A free Render service has no fixed address, so Atlas will probably need "Allow access from anywhere" (0.0.0.0/0). That is only as safe as your database password, so use a long random one.

## 1. The server (Web Service)

Render Dashboard → New → Web Service → pick the repository.

| Field | Value |
| --- | --- |
| Root Directory | `server` |
| Runtime | Node |
| Build Command | `npm ci` |
| Start Command | `npm start` (runs `node src/server.js`) |
| Instance type | Free |
| Health Check Path | `/api/health` (the route exists) |

Environment variables (names only; type the values in Render, never in the repository):

| Name | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | `10000` (Render's default port for web services) |
| `MONGODB_URI` | your Atlas connection string for the production database |
| `JWT_ACCESS_SECRET` | a new random string of at least 32 characters |
| `CLIENT_ORIGIN` | the static site's address, for example `https://tripsathi.onrender.com`, exactly, no trailing slash |
| `TRUST_PROXY_HOPS` | start with `1`; see "Rate limits" below |
| `COOKIE_SAMESITE` | `lax` (leave) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | your mail service, or leave empty (reset and verification emails are then not sent) |
| `AI_PROVIDER`, `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | your AI service, or leave `AI_API_KEY` empty to switch AI off |

The server stops at start-up with a clear message if a value is wrong (`server/src/config/env.js`); read the deploy log.

## 2. The client (Static Site)

Render Dashboard → New → Static Site → same repository.

| Field | Value |
| --- | --- |
| Root Directory | `client` |
| Build Command | `npm ci && npm run build` |
| Publish Directory | `dist` |

Then Settings → Redirects/Rewrites. Add these two rules **in this order** (the API rule first):

| Source | Destination | Action |
| --- | --- | --- |
| `/api/*` | `https://YOUR-SERVER.onrender.com/api/*` | Rewrite |
| `/*` | `/index.html` | Rewrite |

The second rule lets page addresses such as `/dashboard/profile` open directly (it is a single-page app). Use the server's real address.

## 3. Put the data in the database (from your PC)

Point `server/.env` at the **production** database, then, in `server`:

```
npm run db:indexes
npm run seed:catalog
npm run seed:activities
npm run seed:parks
npm run seed:risk
npm run seed:routes
npm run seed:festivals
npm run seed:catalog -- --update
npm run data:quality
npm run admin:create
```

Switch `server/.env` back to your development database afterwards, so tests never run against production. The test suite uses a `_test` database; do not point it at production.

## 4. Check the staging copy

1. Open the static site address; the home page loads, and `https://YOUR-SERVER.onrender.com/api/health/ready` says the database is ready.
2. Register, verify (if mail is set), sign in, sign out. Cookies are `Secure` in production; this needs HTTPS, which Render provides.
3. Plan a trip, save it, open it, run "If the budget changes", download the calendar file.
4. Sign in as admin; open Overview, System card, Data sources.
5. Walk through `docs/BROWSER_CHECKLIST.md`.
6. Leave it idle 15+ minutes, then open it again: the first answer is slow, then normal. Decide whether that is acceptable for your demo.

## Rate limits and the proxy count

The rate limits use the visitor's address. Behind Render's own proxy, and possibly the static site's rewrite, the real address may sit one or two hops back. A wrong `TRUST_PROXY_HOPS` makes every visitor look like one person (limits hit too early) or lets the address be faked. Test: from two different networks, make several wrong sign-ins and see whether one network blocks the other. Adjust to `2` if needed. This was not tested.

Rate limits live in server memory, so run **one** instance only, and they reset whenever the free service sleeps.

## Still true after deploying

Costs are sample estimates; risk profiles and festival dates are unverified; Nepali text is machine-drafted; no booking, payment or live fares; the map and routing services and Open-Meteo weather are free demo services, so check their terms before any public launch (`DEPLOYMENT_SECURITY.md`, item S7).

## If something fails

| Symptom | Likely cause |
| --- | --- |
| Deploy log stops with an environment message | A value in the table above is missing or wrong |
| "Something went wrong" or "The server is not answering right now" on every action | The server is asleep or crashed; open `/api/health` and read the Render log |
| Pages load but sign-in does nothing | The `/api/*` rewrite is missing or points to the wrong address, or `CLIENT_ORIGIN` does not match the site address exactly |
| Opening `/dashboard` directly gives "not found" | The `/*` to `/index.html` rewrite is missing, or comes before the API rule |
| Server cannot reach the database | Atlas Network Access does not allow Render, or the password has a character that needs encoding |
