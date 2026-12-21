# Administrator guide

Everything here needs an administrator account (`npm run admin:create` makes one). Other users are sent away, and the server answers 401 or 403.

## Pages
| Page | What it is for |
| --- | --- |
| Overview | Totals, charts, recent users and activity, catalog health, and the **System** card |
| Destinations, Attractions, Activities | Create, edit, hide, delete. Hidden items disappear from the traveller side but stay in plans that already use them. Exact duplicate names in one destination are refused |
| Users | Activate, deactivate, delete. You cannot do this to your own account. Travellers' trips are never shown to administrators |
| Data sources | Park fees, risk profiles, route legs; mark a record verified only with a named source. Also shows data quality and **names that may be duplicates** |
| AI usage | Calls, tokens, time and fallbacks of the assistant, per feature. A "Why calls failed" list groups failed calls by error code and says what each code means and what to do. No message text exists to look at |
| Change history | Who changed what and when. Search by name, filter, and export as CSV (the export follows the search) |
| Festivals (in Data sources) | Each festival with its dated occurrences, source and check date. A date stays "pending" (travellers see "Date not confirmed yet") until you approve it against the source. Hide a festival by setting it inactive; there is no delete |

## The System card
- Database: whether the server is connected right now.
- Email / AI assistant: whether they are configured in `server/.env`. "Not configured" is normal in development.
- Counts (requests, server errors, rate-limit blocks, failed sign-ins) are **in memory since the server last started**. They are not history: a restart sets them to zero. For history, use the server log.

## Change history: keeping and removing
- Default: every line is kept. That is the safe choice for accountability.
- To keep a copy before cleaning: open Change history, choose filters if you like, press "Export as CSV" (newest 10,000 lines).
- To remove old lines: `cd server && npm run audit:prune -- --days 365` shows how many lines would go. Add `--yes` to delete them. The least you can keep is 30 days. The clean-up writes one line to the history ("Removed N lines older than ...").

## Duplicate names
The list is a hint. "Pashupatinath" and "Pashupatinaht" are probably one place; two real places can also have close names. Open the record on its own page, then hide or delete the wrong one. TripSathi never merges for you.
