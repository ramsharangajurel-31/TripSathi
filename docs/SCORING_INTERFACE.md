# TripSathi — Scoring module interface (design, nothing built yet)

Decision record for technical debt **D7**. Status: **design only**. It is built in Phase 4 (optimization) and extended by Phase 5 (feasibility and risk).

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
