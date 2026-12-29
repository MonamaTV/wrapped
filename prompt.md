# Build Backseat: a year-in-rides web app from Uber's data export

Build a mobile-first web app called **Backseat**. A person downloads their own data from Uber, adds the file in the app, and gets a set of story-style cards about their year in rides that they can share as images. Most users will be on phones, many on mid-range Android devices.

There is no backend. Everything is read and calculated in the browser.

## What you have

```
PROMPT.md            this file
screens/      PNG of every screen: the visual target
source/       the same screens as .dc.html: exact colours, sizes, spacing, copy, SVG artwork
Rider/          my real Rider folder from Uber, with several CSV files
```

How to use them:

- **The data decides what the app can say.** If the design shows something the CSVs can't support, change the design, never the facts.
- **The design decides how it looks.** Match it closely, then extend it using the same style.
- **The numbers, names and dates in the design are invented samples.** Never hardcode them outside the sample year.
- The `.dc.html` files come from a design tool. Read them for inline styles, copy and SVG paths. Don't import them, their `support.js`, or their `<x-dc>` / `<sc-for>` / `{{ }}` syntax. Rebuild the screens as proper components.

## My data is private

`data/Rider/` holds my real trips, including home and work addresses. These rules apply for the whole project:

1. Before anything else, run `git init` if needed and add `data/` to `.gitignore`. Check that it is ignored before your first commit.
2. Never open a CSV directly or print its rows. Inspect files with a script that prints headers and a masked summary only.
3. Never copy real addresses, coordinates, IDs or exact trip times into code, tests, fixtures, docs, commits, screenshots or chat.
4. Tests and the sample year use invented data with the same columns.
5. Never send the data to any outside service, geocoding included.

## Phase 1: Learn the data, then stop

Write `scripts/profile-data.ts`. For every CSV in `data/Rider/`, it reports:

- file name, size, row count, delimiter, encoding
- each column's exact header, detected type, share of empty values, and format with the characters masked (for example `9999-99-99 99:99:99 +9999 UTC`)
- the distinct values and counts for status, product, city and currency columns only
- the earliest and latest year, and trips per year

Then work out, from evidence and not from assumption:

- **Which file holds trips**, and which header patterns identify it. Ignore app analytics files: the app doesn't need them, and they can be large and contain location history.
- **What timezone the timestamps are in.** If they are UTC, "7 am" will be two hours out for South African trips. Everything that depends on hour, weekday, month or year must use the local time of the trip.
- **Whether distance is in miles or kilometres.** Check the header, and sanity-check against trip duration.
- **What each status value means**, and whether driver and rider cancellations can be told apart.
- **Whether Uber Eats orders are mixed in**, and how to recognise them.
- **Whether fares exist**, in which currencies, and for which rows.
- **What place data exists**: addresses, coordinates, both or neither.
- Duplicates, zero-distance trips, missing end times and impossible durations.

Write this up in `docs/DATA_NOTES.md` with no personal values. Include this table, with one row for every card and every record in the design:

| Design element | Columns needed | Available? | Decision: keep, change or drop |
|---|---|---|---|

Suggest new cards if the data offers something better than what's in the design. If fares are present, propose a spending card in the same road-sign style.

**Stop here.** Show me the table, your proposed changes and any open questions, and wait for my reply before building the app.

## Phase 2: Parsing and statistics

Build this as plain TypeScript with no UI code in it, fully tested before you start on screens.

**Import**

- Accept a ZIP exactly as Uber sends it, a single trips CSV, or several CSVs selected together. Many phone users can't easily unzip a file.
- Find the trips file by its headers, not only its name or folder. Match headers tolerantly: letter case, spaces, underscores and small naming differences.
- Read only the entries you need from the ZIP. Parse in a Web Worker so the page stays responsive.
- Turn each row into one normalised `Trip` type. Columns that may be absent are optional in the type.
- Bad rows are skipped and counted, never fatal.
- Return specific errors: not a ZIP or CSV, no trips file found (name the file that was opened), trips file empty, password-protected or damaged ZIP.

**Definitions**

| Statistic | Rule |
|---|---|
| Trip | Completed rides only. No cancellations, no Uber Eats |
| Year | Local start date of the trip |
| Time riding | Sum of trip end minus trip start |
| Waiting | Sum of trip start minus request time. Leave out trips scheduled in advance if you can identify them |
| Average speed | Total distance divided by total riding time |
| Peak traffic | Weekdays, starting 06:00–08:59 or 16:00–18:59 |
| Late night | Starting 22:00–03:59. The "latest" trip is the one closest to 04:00 |
| Regular places | Drop-offs grouped so small address or coordinate differences count as one place |

Put thresholds in one config file. Exclude impossible values from averages and records, and report how many were excluded.

**Passenger type.** Use clear, ordered rules based on the statistics, with a fallback that always applies. Write 6 to 8 types, including "The Peak Hour Regular" from the design. The same data must always give the same type.

**Distance comparison.** The design compares 2 386 km to Joburg–Cape Town and back. Make this work for any total, from 20 km to 20 000 km, using a small table of well-known South African road distances. Label them as approximate.

**Copy must stay true.** Every line on a card must hold for that person's numbers. Write variants for different cases rather than one joke that only fits the sample.

## Phase 3: Screens

Build every screen in `design/`:

1. **Landing** (`Main`)
2. **Get the file** (`GetFile`): links to `https://myprivacy.uber.com/exploreyourdata/download`
3. **Waiting for Uber** (`Waiting`): "Remind me tomorrow" creates a calendar `.ics` file for the next day, with a link back to the app
4. **Add file** (`Import`): show progress while reading
5. **Wrong file** (`WrongFile`): its message changes to match the actual error
6. **Check and name stops** (`Check`): only years found in the data; the newest is selected
7. **Cards 1–8** (`Card1`–`Card8`): trips, distance, time, hours, late nights, places, waiting, summary
8. **Share** (`Share`)
9. **All trips** (`Overview`)
10. **Desktop landing** (`Desktop`): supports drag and drop

"See a sample year" plays the cards with invented data, clearly marked as a sample.

**Behaviour to add that the design doesn't show**

- Cards move by swipe, by the arrow buttons and by the arrow keys. They don't advance on their own.
- "Share this card" shares that card. "Share my year" shares the summary.
- Leave out any card the data can't support, and adjust the progress bar to match.
- With fewer than about 10 trips in a year, show a shorter set that still feels complete.
- "Last year" comparisons appear only if that year has data.
- On All trips, add a "Keep my trips on this phone" switch, off by default. When on, store them in IndexedDB. "Delete my data from this phone" clears everything and confirms that it did.
- Ask before discarding if someone leaves the cards without having kept their data.

**Visual rules**

- Each card is a road sign. The full-screen colour, inset border and large sign shape are the identity, so keep them.
- Colours: blue `#0B4DA2`, green `#00593A`, yellow `#FFC425`, brown `#6A3A1B`, red `#C4261D`, tar `#2B2F36`, text `#25282D`, sky `#CFE0EC`, grey text `#545B64`.
- Typeface: Overpass, self-hosted so that no request goes to Google.
- Sentence case. Numbers use a space for thousands, as in `2 386 km`. No emoji, gradients or drop shadows.
- The design is 390×844. It must also work from 320 to 430 px wide and at short heights such as 360×640, with no clipped content. Respect safe areas and mobile browser bars (`dvh`).
- Large values must fit: test 5, 214 and 1 204 trips, and long place names.

**Accessibility:** real buttons and links, visible focus, touch targets of at least 44 px, text contrast of at least 4.5:1, text alternatives for the signs and charts, and reduced motion respected.

## Phase 4: Sharing

- Create PNGs on the device: Story 1080×1920, Square 1080×1080, WhatsApp 1080×1440.
- Draw them from dedicated layouts on canvas or from SVG. Don't screenshot the DOM. Make sure Overpass has loaded before drawing.
- Use the Web Share API with files where supported, and fall back to downloading the image. Prepare the image before the tap, because iOS Safari can block sharing if work happens between the tap and the share call.
- Place names are hidden by default. The "Show my places" switch adds the names the person typed. Raw addresses and coordinates must never appear on a card or in an image, even when the switch is on. This also covers suburb names in lines like "You left Newtown at 3:42 am".
- Each image carries a small "Backseat" name.

## Privacy is a product promise

The app tells people that their file never leaves their phone. Make that true and checkable:

- No uploads, analytics, error tracking or third-party requests.
- A Content Security Policy that blocks connections to other origins.
- Trip data never goes in URLs, logs or `localStorage`.
- An automated test that imports a file, goes through every card and fails if any request leaves the app's own origin.

Don't use Uber's logo, typeface or brand styling. Keep the line saying Backseat is independent and not affiliated with Uber.

## Stack

React, TypeScript in strict mode, and Vite with Tailwindcss. `fflate` for ZIPs and `papaparse` for CSVs. Vitest for logic and Playwright for flows. Make it an installable PWA that works offline after the first load. Keep other dependencies to a minimum and explain any you add. The output must be a static site that any host can serve.

## How to work

- After I approve Phase 1, continue through phases 2, 3 and 4. Stop only if you hit a decision that changes what the product does.
- Create a short `CLAUDE.md` with the privacy rules, commands, definitions and design rules, so that later sessions follow them.
- Commit locally after each phase. Don't push or deploy.
- When screens are built, take screenshots at 390×844 and 360×640 **using invented data**, compare them with `design/screens/`, and fix the differences.

## Done means

- [ ] My real Rider folder imports, both as separate CSVs and zipped up
- [ ] Totals from the app match a separate calculation made by a script, reported to me as match or mismatch per statistic
- [ ] Tests cover: UTC to local time across midnight and New Year, miles and kilometres, missing columns, cancellations, Eats rows, bad rows, one trip, no trips, and a wrong file
- [ ] The full flow passes in Playwright on a phone-sized Chromium and WebKit
- [ ] The no-outside-requests test passes
- [ ] `git log` and the working tree contain nothing from `data/`
- [ ] The production build runs with no console errors

At the end, tell me what you built, what you changed from the design and why, and anything you couldn't test. Real iPhone and Android sharing will need checking by hand, so give me a short list of steps for that.

Start with Phase 1.