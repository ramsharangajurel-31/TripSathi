# TripSathi — Environment reference

All settings are in `server/.env` (copy `server/.env.example`). They are checked at start-up by `server/src/config/env.js`; a wrong value stops the server with a clear message. Never commit `.env`. Never paste real values into chat, issues or documents.

## Server

| Name | Default | Required | Meaning |
| --- | --- | --- | --- |
| `NODE_ENV` | `development` | no | `development`, `test` or `production`. Production turns on secure cookies. |
| `PORT` | 5000 | no | Port the API listens on. |
| `CLIENT_ORIGIN` | `http://localhost:5173` | no | Allowed browser origin(s) for CORS, comma-separated. No `*`. |
| `LOG_LEVEL` | `info` | no | `fatal` … `trace`, or `silent`. |
| `TRUST_PROXY_HOPS` | 0 | no | Number of proxies in front of the server (needed so the rate limiter sees real IPs when deployed). |
| `RATE_LIMIT_WINDOW_MINUTES` | 15 | no | Window of the global limiter. |
| `RATE_LIMIT_MAX` | 300 | no | Requests per IP per window, over all of `/api` (health is exempt). |

## Database

| Name | Required | Meaning |
| --- | --- | --- |
| `MONGODB_URI` | yes (not in tests) | MongoDB Atlas connection string. Checked for common mistakes (password in the wrong place, missing database name). |

## Accounts and sessions

| Name | Default | Required | Meaning |
| --- | --- | --- | --- |
| `JWT_ACCESS_SECRET` | none | yes (not in tests) | At least 32 random characters. Example-looking text is rejected. |
| `ACCESS_TOKEN_MINUTES` | 15 | no | Lifetime of the access cookie. |
| `REFRESH_TOKEN_DAYS` | 7 | no | Lifetime of the refresh cookie. |
| `REFRESH_GRACE_SECONDS` | 10 | no | How long a just-used refresh token still works (for parallel requests). |
| `BCRYPT_COST` | 12 | no | Password hashing cost (4 to 15). Tests use 4. |
| `COOKIE_SAMESITE` | `lax` | no | `lax`, `strict` or `none`. `none` forces secure cookies. |
| `COOKIE_DOMAIN` | unset | no | Only needed if the site and the API are on different sub-domains. |

## Email

| Name | Default | Meaning |
| --- | --- | --- |
| `SMTP_HOST` | unset | Empty means emails are printed in the server console instead of sent. |
| `SMTP_PORT` | 587 | |
| `SMTP_USER`, `SMTP_PASS` | unset | For Gmail use an app password. |
| `MAIL_FROM` | `TripSathi <no-reply@tripsathi.local>` | Sender shown to the reader. |

Check with: `node scripts/testMail.js you@example.com` (prints settings, never the password).

## AI helpers

| Name | Default | Meaning |
| --- | --- | --- |
| `AI_PROVIDER` | `openai` | `openai` means any OpenAI-compatible service. `anthropic` is also supported. |
| `AI_API_KEY` | unset | Empty means the AI features are switched off and hidden. (`ANTHROPIC_API_KEY` is accepted as the older name when the provider is `anthropic`.) |
| `AI_BASE_URL` | `https://api.openai.com/v1` | Change for another provider (for example Groq). |
| `AI_MODEL` | `gpt-4o-mini` (or a Claude Haiku model for `anthropic`) | The model name, exactly as the provider lists it. |
| `AI_TIMEOUT_SECONDS` | 30 | 5 to 120. |
| `AI_PRICE_INPUT_PER_1K` / `AI_PRICE_OUTPUT_PER_1K` | unset | Optional. Price in US dollars per 1,000 tokens, copied from your provider's price list. Only used for the cost estimate in the admin AI usage summary. Leave empty for token counts only. |

Check with: `node scripts/testAi.js` (and `--models` to list models). The key is never printed.
Hourly allowances (fixed in code, `authRateLimiters.js`): visitors 10 chat / 5 describe-trip per IP; signed-in 60 / 30 per account.

## Other limits fixed in code (not settings)

| Limiter | Allowance |
| --- | --- |
| Register | 10 per hour per IP |
| Failed sign-ins | 10 per 15 minutes |
| Failed password/token attempts | 15 per 15 minutes |
| Planning (preview, compare, alternatives …) | 200 per 15 minutes |
| Trip create / copy | 60 per hour |
| Email requests | 8 per hour |
| Session refresh | 120 per 15 minutes |

## Client

The client reads no secrets. In development, Vite proxies `/api` to the server (`client/vite.config.js`). A production build needs `/api` to reach the server on the same site (or a reverse proxy).

## Scripts (`server/package.json`)

| Command | Use |
| --- | --- |
| `npm run dev` / `npm start` | Run the API |
| `npm test` | All server tests (integration tests need the Atlas test database) |
| `npm run db:check` / `db:indexes` / `db:verify` | Check connection, sync indexes, check constraints |
| `npm run seed:catalog` / `seed:activities` | Load destinations, attractions and activities |
| `npm run seed:parks` (`-- --dry-run`, `-- --update`) | Load park entry fees from the CSV; every row is stored as an estimate |
| `npm run seed:risk` (`-- --dry-run`, `-- --update`) | Load the draft risk profiles (hazards, closures, permits); every record is stored as an estimate |
| `npm run seed:routes` | Load route legs from the planner's built-in tables |
| `npm run routes:compute` (`-- --write`, `-- --refresh`) | Ask the map service for road distances; shows a preview unless `--write` is given |
| `npm run data:quality` | Print verified/estimated counts and missing data |
| `npm run data:locations` / `data:missing` / `data:photos` | Fill coordinates and photos |
| `npm run seed:export` / `sitemap` / `smoke:catalog` | Export client data, build sitemap, smoke-test the catalog |
| `npm run admin:create` | Create an admin account |
