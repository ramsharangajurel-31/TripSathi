# Deployment security checklist

For when TripSathi goes on a public server. Nothing here was tested on a real host; check each item there.

## Server (`server/.env`)
- `NODE_ENV=production`. Strong random `JWT_*` secrets (not the examples). The AI key only here, never in `client/`.
- `CLIENT_ORIGIN` = exactly your web address(es). Other origins are refused (tested offline).
- `TRUST_PROXY_HOPS` = the number of proxies in front of the server (1 behind one load balancer). Wrong value = every visitor looks like one IP, or the IP can be faked, which breaks rate limits.
- Cookies are httpOnly; in production they are `Secure` and need HTTPS.
- Rate limits are in server memory: they reset on restart and are not shared between instances (S6). Run one instance, or add a shared store first.
- Real SMTP: run `node scripts/testMail.js you@example.com`. Without it reset and verification emails are not sent.

## Web server for the client
- Serve over HTTPS and redirect HTTP to it.
- Serve `/sw.js` with `Cache-Control: no-cache`, so updates reach people.
- Add a Content-Security-Policy. A starting point for this app (**unverified; try it in report-only mode first**, and add your map-tile and image hosts):
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' <your API address>; frame-ancestors 'none'; base-uri 'self'`
- The API already sends: `X-Content-Type-Options`, `Strict-Transport-Security`, `X-Frame-Options`, no `X-Powered-By`, `Cache-Control: no-store` on account data (tested).

## Before launch
1. `cd server && npm run scan:secrets` and `npm run audit:deps` (also in `client`).
2. Change the database password if a committed one was ever real.
3. `npm test` in `server` and `client`; walk through `BROWSER_CHECKLIST.md`.
4. Confirm third-party terms (S7): map tiles, Open-Meteo and the AI provider for public use.
5. Back up the database and test a restore.
