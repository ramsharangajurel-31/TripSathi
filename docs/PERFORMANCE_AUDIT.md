# TripSathi - Performance Audit

Date: 2026-12-19. **Baseline from build output only.** No Lighthouse, LCP, INP, CLS, API timing, database profiling or mobile test was run in this audit. Targets cannot be set until those exist.

## 1. Measured now (production build in `client/dist`, built earlier today)

| Measure | Value |
| --- | --- |
| Asset files | 76 |
| Total JavaScript and CSS | 2,045 KB raw, 597 KB gzip |
| Largest chunk | `index` 480 KB raw / 149 KB gzip (app shell, React, router, axios) |
| Charts | `PieChart` 325 KB raw / 94 KB gzip (Recharts) |
| Icons | `fi` 185 KB raw / 46 KB gzip (react-icons) |
| Map | `provinceLayer` 149 KB / 37 KB gzip, `tripMap` 145 KB / 42 KB gzip (Leaflet) |
| Biggest page | `TripDetails` 89 KB / 24 KB gzip |
| CSS | one file, 175 KB raw / 27 KB gzip |
| Local images | 10 files, 480 KB total in `public/images` |
| Lazy routes | 28 (already split by route) |
| Service worker | present (`sw.js`): app shell, assets and read-only trip copy |

## 2. Findings

| ID | Sev | Module | Problem | Reproduction | Proposed fix | Testing |
| --- | --- | --- | --- | --- | --- | --- |
| P-01 | Medium | Metrics | LCP, INP, CLS, API and database timings are unmeasured. | Run Lighthouse and the browser performance panel on 6 key pages. | Measure first (desktop, mid-range mobile, throttled network) and record a baseline | Repeatable script plus manual runs |
| P-02 | Medium | `index.html` | Fonts come from Google Fonts (a third-party stylesheet in the head). It delays first paint and sends visitors' addresses to a third party. | View source. | Self-host the Inter files used (400/500/600/700) with `font-display: swap` | Compare LCP before and after |
| P-03 | Medium | Images (D-06) | Hotlinked 1280 px Wikimedia originals on destination pages. | Network panel on a destination page. | Self-host resized images (for example 480/800 px, WebP or AVIF) with `srcset`, `loading="lazy"` and width/height | LCP and bytes before/after |
| P-04 | Low | Bundle | `index` at 149 KB gzip is acceptable; Recharts (94 KB) loads only on pages that draw charts, which is correct. No single change is justified yet. | `npx vite build` | Re-evaluate after P-01 measurements; do not add memoization without evidence | Bundle report |
| P-05 | Medium | Database | 54 index declarations exist and `db:indexes` runs clean. No query plans were examined; list endpoints use `.lean()` in 61 places. | `explain()` on trip list, catalog search, notifications. | Profile the 6 most-used queries on the Atlas data set | `explain` output saved to this audit |
| P-06 | Low | Server | Outgoing calls have timeouts (AI, weather, routing). Weather and routing calls are not retried. A failed external call is reported, not queued. | - | Keep; document in the integration table | - |
| P-07 | Medium | Rate limiting | The rate limiter uses the default in-memory store: counters reset on restart and are not shared if more than one server process runs. | - | Acceptable for one process; document; do not add Redis without approval | Test with two processes only if scaled |
| P-08 | Low | Maps | OSM public tiles and the public OSRM demo server are used. Fine for development, not a performance or policy fit for production. | - | See `SECURITY_AND_QUALITY_AUDIT.md`, integration table | - |

## 3. Plan once approved

1. Record a baseline (Lighthouse mobile and desktop, 3G-class throttle, 6 pages; `explain` for 6 queries; planning time for 10 trips).
2. Fix the largest measured cost first (expected: fonts and images).
3. Re-measure and keep the numbers in this file.
