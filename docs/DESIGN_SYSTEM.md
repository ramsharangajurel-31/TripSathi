# Design system (as it is, v0.17.10)

This describes what exists in `client/src/styles/`. It is not a redesign.

## Files
`variables.css` (tokens) · `global.css` (reset, base, print) · `layout.css` · `components.css` (buttons, forms, cards, tables, modals, pagination) · `home.css`, `explore.css`, `wizard.css`, `results.css` (trip page), `dashboard.css`, `admin.css`, `auth.css`, `assistant.css` · `responsive.css` · `polish.css` · `dark.css` (loaded last).

## Rules
1. Colours, spacing, radius, shadows, font sizes and z-index come from tokens in `variables.css`. Do not write a new hex colour in a component rule; add or reuse a token.
2. **Text on a coloured background uses the "solid" tokens:** `--color-primary-solid` (and `-hover`, `-active`) and `--color-danger-solid` (and `-hover`). In light mode they equal the brand colours; in dark mode they are darker so white text passes AA. The plain `--color-primary` and `--color-danger` are for text, borders and icons on the page or a card.
3. Muted text (`--color-text-muted`) and secondary text (`--color-text-secondary`) both meet AA on the page and on cards. Do not use them for large decorative fills.
4. Dark mode is `<html data-theme="dark">`; `dark.css` overrides the tokens. A component that uses only tokens needs no dark rule.
5. Controls are at least 44px high (`--control-height`); the small size (36px) is for dense toolbars on desktop.
6. Breakpoints in use: 480, 640, 768, 1024 px (and a few at 560, 720, 900, 1100). Mobile first is NOT used everywhere; check new screens at 360, 768 and 1280.
7. Every animation must stop under `prefers-reduced-motion: reduce`.
8. Focus: use `:focus-visible` with `--shadow-focus`. Never remove an outline without that replacement.
9. Each page has one `<h1>` (from `PageHeader`, `AuthShell`, the home hero, or `EmptyState headingLevel="h1"`) and sets its title with `usePageTitle`.
10. Tables use `<caption>` and `<th scope>`; wide tables sit in `.table-wrapper`.
11. Colour is never the only signal: badges and statuses carry text.

## Contrast (computed from the token values, WCAG 2.x relative luminance)
| Mode | Pair | Ratio | AA (4.5:1) |
| --- | --- | --- | --- |
| Light | Body text on page (#0b2538 on #f4f7f6) | 14.58 | pass |
| Light | Secondary text on page (#566579 on #f4f7f6) | 5.51 | pass |
| Light | Secondary text on card (#566579 on #ffffff) | 5.94 | pass |
| Light | Muted text on page (#627286 on #f4f7f6) | 4.56 | pass |
| Light | Muted text on card (#627286 on #ffffff) | 4.92 | pass |
| Light | White on primary button (#ffffff on #0f766e) | 5.47 | pass |
| Light | White on danger button (#ffffff on #b91c1c) | 6.47 | pass |
| Light | Navy on amber button (#0b2538 on #f59e0b) | 7.32 | pass |
| Light | Warning text on soft (#b45309 on #fef3c7) | 4.51 | pass |
| Light | Success text on soft (#15803d on #dcfce7) | 4.57 | pass |
| Light | Danger text on soft (#b91c1c on #fee2e2) | 5.30 | pass |
| Light | Info text on soft (#0369a1 on #e0f2fe) | 5.17 | pass |
| Dark | Body text on card (#e6edf3 on #121e29) | 14.29 | pass |
| Dark | Secondary text on card (#a3b6c6 on #121e29) | 8.09 | pass |
| Dark | Muted text on card (#7f94a6 on #121e29) | 5.38 | pass |
| Dark | Muted text on page (#7f94a6 on #0b141c) | 5.91 | pass |
| Dark | White on primary button (#ffffff on #0f766e) | 5.47 | pass |
| Dark | White on danger button (#ffffff on #dc2626) | 4.83 | pass |
| Dark | Primary text on card (#0d9488 on #121e29) | 4.51 | pass |
| Dark | Warning text on soft (#fbbf24 on #3a2c0c) | 8.14 | pass |
| Dark | Success text on soft (#4ade80 on #0f3320) | 7.96 | pass |
| Dark | Danger text on soft (#f87171 on #3b1519) | 5.81 | pass |
| Dark | Info text on soft (#38bdf8 on #0c2f45) | 6.50 | pass |

Large text only needs 3:1, but all pairs above meet 4.5:1. Hover, disabled and focus states, images and gradients were not measured.

## Trip page
The trip page has an "On this page" bar (`TripSectionNav`). Each section has an id `trip-<name>` on a `.results__section` wrapper with a scroll offset for the sticky bars. To add a section: wrap it, give it an id, add it to `TRIP_SECTIONS` in `TripSectionNav.jsx`.

## Not covered
Real-device layout, screen-reader output and touch behaviour have not been tested by the author of this document. Use `BROWSER_CHECKLIST.md` section G8.
