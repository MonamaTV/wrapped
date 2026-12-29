# Backseat

Mobile-first, browser-only "year in rides" app built from a person's Uber data export. No backend.

## Privacy rules (always)

- `data/` holds the owner's real Uber export and is git-ignored. Check `git check-ignore data/` before any commit.
- Never open, cat or print a CSV from `data/`. Inspect only with `npm run profile` / `scripts/analyse-trips.ts`, which print headers, masked formats and aggregates.
- Never copy real addresses, coordinates, IDs, exact trip times or amounts into code, tests, fixtures, docs, commits, screenshots or chat.
- Tests, fixtures, screenshots and the sample year use invented data with the real column names.
- Never send data to any outside service (no geocoding, analytics, error tracking, CDNs, Google Fonts).
- Trip data never goes in URLs, logs or localStorage. IndexedDB only, only when the user turns on "Keep my trips on this phone".
- Addresses and coordinates never reach a card or a share image. Only names the user typed, and only with "Show my places" on for images.

## Data definitions

See `docs/DATA_NOTES.md`. In short: trips file is found by headers; trip = `status = completed` and not a delivery product;
year/hour/weekday from `*_timestamp_local` (fallback: UTC + `timezone` column); durations from UTC; distance is miles → km;
waiting = begin − request, excluding scheduled trips; peak = weekday 06:00–08:59 or 16:00–18:59; late night = 22:00–03:59.
Thresholds live in one config file.

## Design rules

Each card is a road sign: full-screen colour, inset border, large sign shape. Colours: blue #0B4DA2, green #00593A, yellow #FFC425,
brown #6A3A1B, red #C4261D, tar #2B2F36, text #25282D, sky #CFE0EC, grey text #545B64. Overpass, self-hosted.
Sentence case. Thousands separated by a space (`2 386 km`). No emoji, gradients or shadows. 320–430 px wide, short heights, `dvh`, safe areas.
Every line of copy must be true for the person's numbers. Not affiliated with Uber; no Uber logo, typeface or brand styling.
Design references: `screens/*.png` (visual target) and `source/*.dc.html` (read for values only, never import).

## Commands

- `npm run dev` — dev server (no CSP in dev; the build adds it)
- `npm run build` — typecheck and build the static site into `dist/` (CSP meta, offline service worker)
- `npm test` — Vitest unit tests (`tests/`, invented data only)
- `npm run e2e` — Playwright on phone-sized Chromium and WebKit (`e2e/`); writes screenshots to `screenshots/` (git-ignored)
- `npm run profile` — masked profile of `data/Rider/`
- `npm run verify` — real export vs a separate calculation; prints match/mismatch only
- `npx tsx scripts/analyse-trips.ts` — aggregate evidence checks

## Layout

- `src/lib/` — plain TypeScript, no UI: import (ZIP/CSV, worker), parse, stats, places, passenger, distance, deck (all card copy), config (thresholds)
- `src/share/render.ts` — canvas share images (Story 1080x1920, Square 1080x1080, WhatsApp 1080x1440)
- `src/screens/`, `src/components/` — React screens and the road-sign SVGs
- Copy lives in `src/lib/deck.ts` so the screen and the images say the same thing.
