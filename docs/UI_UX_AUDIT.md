# TripSathi - UI/UX Audit

Date: 2026-12-19. **Limits of this audit:** it is a code-level audit. No screen was opened at the six widths (1440, 1280, 1024, 768, 425, 375 px), no screen reader or keyboard run was done, and no contrast was measured now. A visual judgment of each screen needs a browser session, proposed for Phase B.

## 1. What the code shows

| Item | Evidence |
| --- | --- |
| Design tokens | `client/src/styles/variables.css` (149 lines) and `dark.css` (201 lines); `docs/DESIGN_SYSTEM.md` exists; AA contrast for 23 token pairs was computed at v0.17.10 |
| CSS size | 17 files, 10,751 lines. Largest: `results.css` 1,936, `dashboard.css` 1,698, `explore.css` 1,284, `components.css` 1,027 |
| Responsive rules | one `responsive.css` (298 lines) plus rules inside other files |
| Accessibility hooks | 498 `aria-` attributes; 49 uses of `focus-visible`, `prefers-reduced-motion` or `matchMedia`; `<caption class="sr-only">` on the budget table |
| Loading | route-level `Suspense` and 28 lazy routes |
| Images | catalog images are hotlinked from Wikimedia Commons (see `TOURISM_DATA_QUALITY_AUDIT.md`) |

## 2. Findings

| ID | Sev | Module | Problem | Reproduction | Proposed fix | Testing |
| --- | --- | --- | --- | --- | --- | --- |
| U-01 | Medium | All screens | Visual consistency, spacing and layout at the six widths are **unmeasured**. | Open each page at each width. | Phase B visual pass with screenshots per width; fix overflow, clipping, touch targets under 44 px. | Manual checklist + a small automated overflow check |
| U-02 | Medium | Cost display (`BudgetBreakdown.jsx`, `ItineraryTimeline.jsx`) | Totals are labelled "Estimated" with a disclaimer, but there is no per-line status (estimate / official / unknown), no "last reviewed" date and no "what is excluded" list in one place. | Open any trip's budget. | Add a status chip per category and a data-review date (needs D-02). | Component test + visual check |
| U-03 | Medium | Home (`components/home`) | Content to review against the brief: repeated sections, sample itineraries and "budget matches" showing exact-looking figures, any rating-like or testimonial-like text. | Read the home page in both languages. | Content review; remove or label anything that looks like a confirmed claim. | Manual |
| U-04 | Medium | Itinerary | Travel legs, durations and weather per day exist in data but how clearly they appear on one screen is unassessed; "why was this recommended" is shown only through scoring reasons. | Open a trip. | Redesign review of `TripDetails.jsx` (89 KB chunk, the largest page). | Manual + visual |
| U-05 | Low | `<img>` without `alt` | Up to 4 `<img` lines were found without an `alt` on the same line (some may span lines). | `grep` in `client/src`. | Check each; decorative images get `alt=""`. | Lint rule `jsx-a11y` or manual |
| U-06 | Medium | Accessibility | Keyboard order, focus trapping in dialogs/drawers, screen-reader names and error announcements are unverified. No automated accessibility test exists. | Tab through each flow. | Phase B accessibility pass with axe plus manual keyboard run. | axe + manual |
| U-07 | Low | Calendar | No month-grid calendar exists, only a festival month list; the brief assumes a calendar screen. See `C-01`. | - | Decide after the calendar investigation. | - |
| U-08 | Low | Nepali | About 800 texts are machine-drafted and unreviewed; long Nepali strings may overflow buttons. | Switch language, open the wizard at 375 px. | Reviewer pass + overflow check. | Manual |

## 2b. Found in the owner's home page recording (2026-12-19), dark mode, one width

Fixed the same day (see `CHANGELOG.md`, "Unreleased - Home page fixes"): unreadable text in dark mode (U-09), signed-in visitors offered "Create an account" (U-10), home cards showing catalog numbers as star ratings (U-11), map province counts and province link (U-12), cut-off season row (U-13).
Also fixed 2026-12-20: star ratings removed from the explore cards. Still open: the same dark-teal-as-text pattern may exist in smaller labels (`--color-primary-hover` used as link hover colour); festival card layout and year (C-06); exact-looking totals with a small disclaimer (U-02); assistant list formatting; nav highlight when jumping to a section; the floating "Ask" button over content. Light mode, mobile widths and Nepali were not in the recording.

## 3. Screens most likely to need redesign (to be confirmed visually)

By size and complexity, not by sight: trip details (`TripDetails.jsx` plus 47 trip component files), the dashboard (`dashboard.css` 1,698 lines), the explore pages (`explore.css` 1,284 lines) and the home page (`home.css` 817 lines). Admin pages share one `admin.css` (662 lines) and were not judged.

## 4. Proposed order for Phase B (after approval)

1. Screenshot every route at the six widths, light and dark, English and Nepali.
2. Record defects (overflow, contrast, touch size, empty/error/loading states).
3. Fix shared components first (button, card, table, dialog, form field), then pages.
4. Keep plain CSS and the existing tokens. No Tailwind.
