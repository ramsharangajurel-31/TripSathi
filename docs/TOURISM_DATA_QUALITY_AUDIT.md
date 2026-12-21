# TripSathi - Tourism Data and Cost Quality Audit

Date: 2026-12-19. Based on the seed files, models and UI code. No outside source was contacted in this audit, so no figure below has been checked against an official source.

## 1. What exists

| Data | Count | Provenance today |
| --- | --- | --- |
| Destinations | 100 | `dataSource {name, url}`, `verificationStatus` (`estimated` or `verified`), `lastVerifiedAt`. All seed records use the default sample source. 0 verified. |
| Attractions | 302 | same |
| Activities | 40 (10 tagged local) | same |
| Protected-area fees | 20 | Source name and URL (Nepal Tourism Board park entry fees), `checkedOn`, VAT note. NTB itself says to verify with the responsible authority. |
| Risk profiles | 32 | Marked as drafts "not verified" |
| Route legs and flights | 5 direct roads, 5 flights, rest estimated through Kathmandu | model records source and verified state |
| Images | 132 records | Wikimedia Commons URL, credit string with licence, `approved` flag |
| Festivals | 15, months only | none |

Per-day costs are stored per destination as `stay`, `food`, `localTransport` for three budget levels (budget, standard, premium), in NPR per person per day.

The model already **blocks "verified" without a real source name and a date** (`models/shared.js`). That rule is good and should stay.

## 2. Gaps against the requirements (sections 8.1 to 8.3)

| Required | Present | Missing |
| --- | --- | --- |
| Data-type classes A to D (official, provider-confirmed, market estimate, dynamic) | No | A field for the class on each cost and fact |
| Source name, URL | Yes | Source type |
| Verification date | `lastVerifiedAt`, `checkedOn` | Last updated date as a separate field |
| Valid from / valid until | No | Both |
| Status list (official, provider confirmed, verified, estimated, unverified, expired, temporarily unavailable) | `estimated`, `verified` only | Five statuses |
| Confidence level | No | Field |
| Currency, unit | NPR and "per person per day" implied in code; `unit` only on park fees | Explicit on every cost |
| Notes, reviewer | Notes only on some models | Reviewer |
| Approval before publishing | Records are `active`/hidden, not reviewed/approved | Draft, reviewed, published workflow |

## 3. Findings

| ID | Sev | File / module | Problem | Reproduction | Proposed fix | Testing |
| --- | --- | --- | --- | --- | --- | --- |
| D-01 | High | `server/data/seed/*.json` | Every destination, attraction and activity is a sample estimate. No record is verified. The planner totals (for example NPR 36,225 for Pokhara) are therefore estimates, even though the figure looks exact. | `npm run data:quality` | Keep them labelled; verify the highest-traffic destinations first, with a source and date | Existing "verified needs source and date" tests |
| D-02 | High | Models (`shared.js`, `Destination.js`, `ProtectedArea.js`) | Provenance is too thin for 8.2 (see table above). | Read the schema. | Smallest compatible change: add optional fields to the existing `addDataQuality` helper so every model gets them without a data migration | Model tests; migration is additive |
| D-03 | High | Cost model (`planner/costs.js`, `options.js`) | Costs have no class (official / quote / estimate / dynamic) and no range. A single number is shown. Section 8.3 asks for ranges and a status per category. | Open a trip's cost table. | Store a low-high range per category plus status; show the total as a range or with its uncertainty. This changes business logic, so it needs explicit approval and tests that keep the verified Pokhara figure reproducible | Hand-calculated tests; compare before/after |
| D-04 | Medium | `ProtectedArea` and `protected-area-fees.csv` | 20 fee records cite the NTB page and a check date but are still "awaiting verification". Fees change by notice; VAT handling differs by source. | Open admin park fees. | Check each against the official notice and record the source, then mark verified; show "checked on" to travellers | Tests on the verified rule |
| D-05 | Medium | `risk-profiles.json` | 32 profiles are drafts from "general planning knowledge". The risk class and permit text could be wrong for a particular season. They are shown as drafts. | Open a high-altitude trip. | Review with a reliable local source; keep draft label until then | Existing draft-flag tests |
| D-06 | Medium | `media.json`, image display | 132 images are hotlinked from `commons.wikimedia.org/Special:FilePath` at 1280 px. The licence (CC BY-SA and others) needs visible attribution; hotlinking large originals is slow and against Wikimedia's guidance for production. Whether the credit is shown on every page where the image appears was **not** checked. | Open a destination page. | Check credit display; download, resize and self-host approved images | Visual check + a test that every image has credit |
| D-07 | Medium | Coordinates | The Phase 0 audit recorded 30 destinations and 198 attractions without coordinates; location files were added since. The present count was not re-measured in this audit. | `npm run data:quality` | Re-measure; verify coordinates on a sample | Data-quality script output |
| D-08 | Medium | Weather, flights, bus fares, road status | Weather uses Open-Meteo's free tier (non-commercial terms). Flight and bus costs are estimates; there is no live fare integration. | - | Label as dynamic; keep estimates labelled; do not add a live fare feed without approval | - |
| D-09 | Low | Accommodation, restaurants, operators | No provider records exist; accommodation cost is a per-day level, not a hotel. | - | Out of scope unless you approve a provider table | - |
| D-10 | Low | Local experiences | 10 of 40 activities tagged "local experience" by me, not reviewed by a local source. | - | Review | - |

## 4. Where reliable data could come from (to check, not yet checked)

Nepal Tourism Board; Department of National Parks and Wildlife Conservation; Ministry of Culture, Tourism and Civil Aviation; conservation-area authorities; Department of Roads; Department of Hydrology and Meteorology; official festival calendars; and licensed operators for quotations. Each source's terms and licence must be read before any data is copied. This audit did not do that.

## 5. Honest statement for the UI

Until D-01 to D-03 are done, the interface must keep saying "estimate". It does today (`BudgetBreakdown.jsx` shows "Estimated total" and a disclaimer; `DataQualityBadge.jsx` shows "Estimated details"). What is missing is a per-category status and a review date.
