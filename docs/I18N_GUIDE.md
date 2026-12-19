# Language support (English and Nepali)

## How it works
- The English sentence in the code is the key: `t("Log in")`. In Nepali, `client/src/i18n/ne.js` maps it to `लग इन`. A text with no Nepali entry shows in English, so a gap never breaks a screen.
- In a component: `const { t } = useT();` (from `hooks/useT`). Outside React (validation, utilities): `import { t } from "../i18n/lang"`.
- Placeholders: `t("Step {current} of {total}", { current, total })`; keep `{current}` and `{total}` exactly in the Nepali text.
- The choice is kept in the browser (`localStorage`, key `tripsathi-lang`); `<html lang>` follows it, and the Devanagari font (Noto Sans Devanagari, from Google Fonts) is loaded only when Nepali is chosen.
- Prices stay in NPR with the existing digit style. Dates use the existing formatter.

## Adding a text
1. Write it in code as `t("English text")`.
2. Add the same English text as a key in `ne.js`.
3. If the text reaches `t()` through a variable (for example `t(item.label)`), also list the English text in `i18n/dynamicKeys.js`.
4. Run `cd client && npm test`. The tests fail if a `t("...")` has no Nepali entry, a placeholder differs, or an entry is left over.

## Adding a language
Create `xx.js` like `ne.js`, add it to `i18n/lang.js` (`LANGUAGES`, `getLang`, `t`) and `hooks/useT.js`, and extend the tests.

## Status: what is and is not translated (v0.18.3)
- **Translated:** top bar, footer, language and theme controls, sign in and sign up, password screens, email confirmation, the planning wizard (all five steps, "describe your trip"), home page, destination list, saved trips, dashboard, notifications page, profile, the trip page panels (itinerary, budget, weather, risks, what-if, scenarios, readiness, spending, checklist, share, history, edit dialogs), the assistant window, form checks, dialogs, states, interest, difficulty, time-of-day and trip-idea names (about 800 texts in `client/src/i18n/ne.js`).
- **Server messages (v0.18.2):** the browser sends `Accept-Language: ne`; the server answers about 50 known error messages and its own notification texts (welcome, budget, reminders) in Nepali (`server/src/i18n/ne.js`). Only exact known messages and listed patterns are translated; anything else stays English; error codes never change. Stored notification text is not changed: it is translated when it is read.
- **Place names (v0.18.3):** destinations and attractions have an optional `nameNe` (all 10 destinations and 81 attractions in the seed). The destination lists, cards and pages show it in Nepali. **You must run `npm run seed:catalog -- --update` once** to put it in the database. Attraction names are stored and sent to the browser but are not yet shown anywhere in Nepali, the home-page map popups still use the English name, and search does not match Nepali names (that would need a new text index).
- **AI assistant:** when the website is in Nepali the browser sends `language: "ne"` and the assistant is told to answer in Nepali. Quality unverified.
- **Not translated:** the admin panel; emails; catalog descriptions (destination, attraction and activity text), FAQ, travel guide, festival text and sample-trip text; validation messages from the server (the form checks in the browser are translated); the weather-alert notifications; the printed and shared trip card; Devanagari digits.
- **All Nepali text is machine-drafted and has not been reviewed by a native speaker.** Have a fluent reader check `client/src/i18n/ne.js`, `server/src/i18n/ne.js` and the place names before it is shown for evaluation.
- Layouts were not checked with longer Nepali text in a browser (see `BROWSER_CHECKLIST.md`, G11).
