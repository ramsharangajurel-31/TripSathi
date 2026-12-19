# TripSathi – Your Intelligent Travel Companion

**AI-Powered Tourism Itinerary and Budget Optimization System in Nepal**
Final-year BIM project. Current version: **1.0.0-rc.1** (release candidate; see `docs/RELEASE_NOTES.md` and `docs/RELEASE_CHECKLIST.md`).

TripSathi helps a traveler plan a trip in Nepal: choose places, dates, group and
budget, and get a day-by-day itinerary with a cost estimate, a route, weather and
alternatives. It is a **planning and decision-support tool**. It is not a hotel,
flight or tour booking site, and it takes no payments.

```
TripSathi_project/
  client/   React 19 + Vite + plain CSS (the website)
  server/   Node.js + Express 5 + MongoDB (Mongoose) + JWT (the API)
```

---

## 1. Run it on your computer

You need [Node.js](https://nodejs.org) (current LTS) and a MongoDB database
(a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster works).

### Server

```bash
cd server
npm install
cp .env.example .env        # Windows: copy .env.example .env
```

Open `server/.env` and set the two required values:

| Setting | What to put |
|---|---|
| `MONGODB_URI` | Your MongoDB connection string |
| `JWT_ACCESS_SECRET` | A long random text (32+ characters). Make one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |

Never share `.env` and never commit it.

Load the places, attractions and activities, then start the server:

```bash
npm run seed:catalog        # destinations and attractions
npm run seed:activities     # activities derived from the attractions
npm run dev                 # API on http://localhost:5000
```

### Client

```bash
cd client
npm install
npm run dev                 # website on http://localhost:5173
```

The client sends every `/api` request to the server through the Vite proxy, so
start the server first.

### Accounts

There are **no built-in demo accounts**: passwords are stored hashed in the database.

- **Traveler:** open `/register` and create an account.
- **Administrator:** run `npm run admin:create` in `server`. It asks for a name,
  email, phone and password (the password is not shown), then use that login at
  `/login`. The admin panel is at `/admin`.

---

## 2. Optional settings (`server/.env`)

| Feature | Setting | Without it |
|---|---|---|
| **AI assistant** (the **Ask** chat and "Describe your trip") | `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | The AI buttons are hidden; everything else works |
| **Emails** (forgot password, confirm email) | `SMTP_*` (nodemailer is already in `package.json`; run `npm install`) | The email text with its link is printed in the server console |

**Checking email.** After filling in `SMTP_*`, run `node scripts/testMail.js you@example.com`
in `server`. It prints the server it used (never the password) and whether the message
was accepted. A Gmail address needs an "app password", not your normal password.

**AI provider.** Any OpenAI-compatible service works. OpenAI's API has no free plan;
Groq and Google Gemini have free plans with limits. Ready-made examples are in
`server/.env.example`. The key stays on the server and is never sent to the browser.

---

## 3. Useful commands

**Server** (`cd server`)

| Command | What it does |
|---|---|
| `npm run dev` | Start with auto-restart |
| `npm test` | Run all tests (needs the test database; see `tests/support/testDb.js`) |
| `npm run seed:catalog -- --update` | Reload the catalog after editing the seed files |
| `npm run admin:create` | Create an administrator |
| `npm run data:photos` | Search for place photos and list them for approval in `data/seed/national/media.json` |
| `npm run sitemap -- https://your-domain` | Write the sitemap for search engines |
| `npm run scan:secrets` | Look for passwords and keys in project files (prints file and line only) |
| `npm run audit:deps` | List known vulnerabilities in the packages used in production |
| `npm run ai:eval` | Run 12 live checks of the AI assistant with your own key (reads the answers to you) |
| `npm run audit:prune -- --days 365` | Dry run for removing old change-history lines (add `--yes` to delete) |

**Client** (`cd client`)

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build in `dist/` |
| `npm run lint` | Check the code with ESLint |
| `npm test` | Tests of the pure logic (CSV, currency, dates, seasons, save payloads) |
| `npm run audit:deps` | List known vulnerabilities in the packages used in production |

---

## 4. What the website does

**Public**
- Landing page: hero, quick budget planner, seasonal picks, festival calendar,
  ready-made trip ideas, destinations by province, FAQ
- Plan a trip **without an account** (the plan is kept on the device and saved after sign-up)
- Destination pages, travel guide, shared trip links
- Login, register, forgot password, email confirmation
- Light and dark mode, phone tab bar, English and Nepali (नेपाली) interface; see `docs/I18N_GUIDE.md`
- Installable, with a read-only offline copy of a trip you opened before

**Traveler account**
- Dashboard: statistics, next trip, "get ready" progress, places in season,
  journey map, badges, favourites, notifications
- **Trip wizard** (5 steps): places and dates, budget and travelers, interests,
  preferences, review. Optional AI "describe your trip" box
- **Itinerary:** photo header, overview, day-by-day timeline, budget breakdown
  (charts), route map, weather, alternatives, **best plan for your budget**
- **Edit** details, add, remove and reorder activities; version history
- **What-if simulator** and **compare** two trips
- Packing checklist, spending tracker, share link (WhatsApp, picture card),
  copy a shared trip, plan again, print or save as PDF
- Weather check for a trip, with suggested day moves and swaps
- Feasibility and risk notes in plain words (no secret score), and a best-plan search
- Advanced what-if scenarios and side-by-side scenario boards
- Trip readiness list (what you say is done), calendar file (.ics) and reminders
- Favourite places, travel preferences, profile, change password
- **Your data:** download a copy of everything stored, or delete your account

**Administrator**
- Overview with statistics, charts and a "needs attention" data check
- Manage destinations, attractions, activities, parks, risk notes, route legs and users:
  search, filters, sorting, export to CSV, bulk hide/show, import map locations from CSV
- AI usage page, system status card, near-duplicate name report, and a change history
  with CSV export (see `docs/ADMIN_GUIDE.md`)

**AI assistant** (when a key is set): a travel chat grounded in the TripSathi
catalog, and a box that reads a trip described in words and fills the form.
The traveler always reviews the form; invented places and impossible values are removed.

---

## 5. How the numbers are produced

- **Prices are sample estimates** in NPR for demonstration, not live prices.
- **Itineraries and costs come from a rule-based planner** (`server/src/services/planner`).
  The same input gives the same plan. The AI is used only to *read* a described trip
  and to answer questions; it does not set prices or build the itinerary.
- **Cost model:** costs are per person per day; children count as 50%; a 5%
  miscellaneous buffer is added. Every page uses the same model.
- **Best plan for your budget** tries every combination of stay, transport and pace
  with these same rules and shows the best fits. It is a fixed-rule search, not AI.
- **Weather** comes from Open-Meteo (no key needed). **Routes** use the public OSRM
  demo server. Both are free services and can be slow or unavailable.
- **Map tiles** use OpenStreetMap's free servers. For a busy public site, use a paid provider.

---

## 6. Security notes

- Passwords are hashed (bcrypt). Sign-in uses short-lived JWT access tokens and
  refresh tokens in HTTP-only cookies. Admin routes check the role on the server.
- Every request body is validated on the server (Zod) and unknown fields are refused.
- Rate limits protect sign-in, sign-up, emails, planning and AI calls. The AI chat and
  "Describe your trip" allow fewer requests per hour to visitors (counted by IP address)
  than to signed-in users (counted per account).
- Secrets live only in `server/.env`. Do not commit it. `npm run scan:secrets` checks the project.
- Details and what is and is not tested: `docs/SECURITY_AUDIT.md`, `docs/DEPLOYMENT_SECURITY.md`.

---

## 7. Before putting it online

- Set `NODE_ENV=production`, a strong `JWT_ACCESS_SECRET`, and `CLIENT_ORIGIN` to your domain.
- Set up real email (`SMTP_*`) and check it with `node scripts/testMail.js you@example.com`.
- Put your own photo at `client/public/images/hero.jpg` and fill `client/src/data/siteConfig.js`.
- Run `npm run sitemap -- https://your-domain`.
- Use a paid map-tile provider if you expect many visitors.
- Review the photos and map locations in the admin panel's **Needs attention** list.
- Work through `docs/DEPLOYMENT_SECURITY.md` and `docs/RELEASE_CHECKLIST.md`.

---

## Documentation

| File | What it covers |
| --- | --- |
| `docs/ARCHITECTURE.md` | Layers, request flow, planner, AI boundary |
| `docs/DATABASE.md` | The 8 collections, relationships (diagram), indexes |
| `docs/API_REFERENCE.md` | All 114 endpoints with access and limits |
| `docs/ENVIRONMENT.md` | Every setting, limits, commands |
| `docs/DATA_MODEL_ROUTES.md`, `docs/SCORING_INTERFACE.md` | Designs, now built in Phases 3 and 4 (the documents record the decisions) |
| `docs/PROJECT_AUDIT.md`, `docs/ARCHITECTURE_REVIEW.md` | State of the project at v0.17.0 (before Phase 0.5) |
| `docs/SECURITY_AUDIT.md`, `docs/DEPLOYMENT_SECURITY.md` | Findings with their current status; hosting checklist |
| `docs/FEATURE_COMPLETION_MATRIX.md`, `docs/TECHNICAL_DEBT.md`, `docs/ENHANCEMENT_ROADMAP.md` | What is done, what is left, and why |
| `docs/EVALUATION.md` | How the numbers are produced and how to check them |
| `docs/ADMIN_GUIDE.md`, `docs/DESIGN_SYSTEM.md` | Administrator handbook; colours, contrast and layout rules |
| `docs/RELEASE_NOTES.md`, `docs/RELEASE_CHECKLIST.md`, `docs/COMMIT_PLAN.md` | The release: what changed, what you must check, how to commit it |
| `docs/BROWSER_CHECKLIST.md` | Manual check of the screens |

## 8. Not included (by design)

Hotel, flight or tour booking, payments, and live prices. TripSathi gives
estimates and plans; it does not sell anything.

Personalization (module 8) is built: saved preferences start new trips, the dashboard suggests places with reasons, and you can hide suggestions. Group collaboration (module 9) is built: invite people to a trip as viewer or editor, comment together. Local experiences (module 10) and travel impact (module 11) are built in a small form; see `CHANGELOG.md` for what they do and do not cover. Nepali covers the main screens only (see `docs/I18N_GUIDE.md`).
