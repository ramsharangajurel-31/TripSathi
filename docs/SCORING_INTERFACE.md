# TripSathi — Scoring module interface

Decision record for technical debt **D7**. Status: **built in Phase 4 (v0.17.4)**, in `server/src/services/planner/scoring/`. Phase 5 adds the season and risk components.

## 0. What was built, and where it differs from the design below

- Files: `constants.js` (all thresholds and presets), `normalize.js`, `metrics.js`, `components.js`, `constraints.js`, `index.js`. The design listed `weights.js`; the weights live in `constants.js` with the other numbers.
- Components computed today: `budgetFit`, `timeEfficiency`, `interestMatch`, `comfortFit`, `dataQuality`. `seasonFit` and `riskPenalty` return "not applicable" and are left out of the sum.
- Hard rules: `OVER_BUDGET`, `NO_TIME_FOR_ACTIVITIES` (travel is 80 % or more of the usable hours). Soft rules: `TOO_MUCH_TRAVEL` (over 40 %), `INTENSITY_ABOVE_SETTING`, `LOW_INTEREST_MATCH` (under half the chosen interests), `LONG_LEG_FOR_RELAXED_PACE` (over 8 hours). "All activities out of season" waits for Phase 5.
- Usable hours are 12 per day. Travel scores 1 at no travel and 0 at 60 % of usable time. Budget scores 1 up to 90 % of the budget and 0 at 100 %.
- Presets: `balanced`, `budget`, `comfort`, `interests` (the traveller can choose these) and `time` (internal). **The weights are starting points chosen by hand, not tuned on real traveller data.** The 10-trip fixture in `tests/planner.scoring.test.js` records the class each sample trip must get.
- Decision (owner): travellers see the **class and the reasons, not the 0 to 100 number**. The number is used for ranking only.
- Wiring: the optimizer adds a `best-fit` option and scores every option; alternatives (swaps and stays) report `scoreChange`; what-if returns `scores { before, after, scoreChange }`; compare returns `fit` per trip and `betterFit`. All of these accept an optional `priority`. The existing fields and options are unchanged.
- **Phase 5 (v0.17.5):** `seasonFit` and `riskPenalty` are now computed from `planner/risk/`. New rules: `OUT_OF_SEASON`, `ACCLIMATISATION`, high-severity profile hazards (soft); `CLOSED_IN_SEASON` and `EXTREME_ASCENT` (hard). The presets gained season and risk weights (hand-picked, not tuned).
- Known limits: the generator still chooses activities by sorting and trimming; the shared score is not used inside it yet. Destination and "explore" suggestions are not scored because they are not whole plans.

## Original design (kept for the record)

## 1. The problem today

The planner picks activities by sorting and trimming. It never compares whole plans. There is no objective function, no weights, no normalization, and no clear line between a plan that is fine, one that is a poor fit, and one that cannot work. The budget optimizer, the alternatives list and the what-if tool each have their own ad-hoc rules, so they can disagree.

## 2. Goals

1. One scoring module that all three tools share.
2. Deterministic: same input, same score. No randomness, no AI, no network.
3. Explainable: every score comes with plain-language reasons.
4. Honest: the score measures fit to the traveller's stated needs on **estimated data**. It never claims to be a verified or "best possible" answer.
5. Tunable: weights are data, not code, so presets and tests can change them.

## 3. Where it lives

`server/src/services/planner/scoring/` (new folder, pure functions, no database or network inside).

| File | Role |
| --- | --- |
| `index.js` | `scoreTrip`, `rankTrips`, `classifyTrip` |
| `components.js` | One small function per component (cost, time, interests …) |
| `constraints.js` | Hard rules that make a plan infeasible |
| `weights.js` | Preset weights |
| `normalize.js` | Turns raw numbers into 0 to 1 |

The catalog and route data are passed in as arguments, as the rest of the planner already does.

## 4. Interface

```js
scoreTrip(catalog, trip, request, { weights = PRESETS.balanced } = {})
// -> {
//   classification: "feasible" | "less-suitable" | "infeasible",
//   score: 0..100,                       // 0 when infeasible
//   components: {                        // each 0..1, with the weight used
//     budgetFit:      { value, weight, detail },
//     timeEfficiency: { value, weight, detail },
//     interestMatch:  { value, weight, detail },
//     comfortFit:     { value, weight, detail },   // intensity, pace, travel hours per day
//     seasonFit:      { value, weight, detail },   // best season, weather
//     riskPenalty:    { value, weight, detail },   // Phase 5: altitude, road, season risks
//     dataQuality:    { value, weight, detail },   // how much of the plan rests on verified data
//   },
//   violations: [{ code, message, hard }],          // why it is infeasible or less suitable
//   explanation: ["Fits the budget with Rs 4,200 to spare.", "…"],
//   dataNotes: ["3 of 12 prices are estimates."]
// }

rankTrips(catalog, trips, request, options)  // -> sorted [{ trip, result }]
classifyTrip(catalog, trip, request)         // -> classification and violations only (cheap)
```

`request` is what the traveller asked for: budget, dates, travellers, interests, intensity, pace, and the priority preset.

## 5. Classification

| Class | Meaning | Examples |
| --- | --- | --- |
| `infeasible` | Cannot work as stated. Hard rule broken. | Total cost above the budget with no option left to cut; travel hours leave no time for activities; a stop's activities are all out of season; more days of travel than days available. |
| `less-suitable` | Works but is a poor fit. Soft rules broken. | Over 70 % of the days spent travelling; activity intensity above the traveller's setting; interest match below a threshold; a long single leg for a relaxed pace. |
| `feasible` | Meets every hard rule and the soft rules. | |

Rules are listed in `constraints.js`, each with a code, so tests and the UI can refer to them. Thresholds are constants in one place, not scattered in functions.

## 6. Score

```
score = 100 × Σ (weight_i × value_i) / Σ weight_i       (components that apply)
```

- Each `value_i` is normalised to 0..1 (1 is best) with fixed, documented formulas. Example: `budgetFit = 1` when the total is at or under 90 % of budget, falling linearly to 0 at 100 %. Over budget makes the plan `infeasible`, not just a low score.
- `riskPenalty` and `seasonFit` return "not applicable" (excluded from the sum) until their data exists. A missing component never counts as a good one.
- `dataQuality` lowers the score slightly when a plan relies on estimates, and is always shown beside the score.

### Presets (starting points, to be tuned with real examples)

| Preset | Emphasis |
| --- | --- |
| `balanced` (default) | even mix |
| `budget` | `budgetFit` and low cost |
| `comfort` | `comfortFit`, fewer travel hours |
| `interests` | `interestMatch` |
| `time` | `timeEfficiency` |

Exact weight values are **not** chosen here. They are chosen in Phase 4 by testing on sample trips and showing you the results.

## 7. How the existing tools use it

| Tool | Change in Phase 4 |
| --- | --- |
| Optimizer (`optimizer.js`) | Produces candidate plans by changing one thing at a time (cheaper stay, fewer activities, other transport), then `rankTrips` orders them. The output keeps its current fields and gains `classification`, `score`, `explanation`. |
| Alternatives (`alternatives.js`) | Ranks swaps by score gain, not only by price. |
| What-if (`whatIf.js`) | Returns `before` and `after` scores next to the cost difference. |
| Generator (`generator.js`) | Keeps working as today. Later it can ask `scoreTrip` to choose between its own candidates. |

## 8. Testing plan (Phase 4)

- Unit tests for every component formula with hand-calculated values.
- One test per hard rule (breaks it and is `infeasible`; just under the limit and is `feasible`).
- A "monotonic" test: raising the budget never lowers `budgetFit`.
- Determinism test: 100 runs, identical result.
- A fixture of 10 sample trips with expected classes, reviewed by you.

## 9. The AI companion (Phase 7) and this module

The assistant may **call** scoring (through a server-side tool) and **explain** the result. It may not change a score, invent a component, or present a plan as feasible when `classifyTrip` says otherwise.

## 10. Open questions for you

- Is a single 0–100 number useful for travellers, or should the UI show only the class and the reasons? (The number is still needed internally for ranking.)
- Which priority presets should travellers see? Proposal: Balanced, Budget, Comfort, Interests.
