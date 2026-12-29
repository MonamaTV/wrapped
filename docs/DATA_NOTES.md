# Data notes

Findings from `scripts/profile-data.ts` (masked shape of every CSV) and
`scripts/analyse-trips.ts` (aggregate checks on the trips file). Neither script
prints a row. This file holds no addresses, coordinates, IDs, exact times or
amounts from the real export.

## Files in the Rider folder

| File | Use | Notes |
|---|---|---|
| `rider_lifetime_trips-0.csv` | **Trips. The only file the app needs.** | 87 columns, comma-delimited, UTF-8 (ASCII), `\n` line breaks, no BOM, no parse errors, every row has 87 fields. |
| `rider_lifetime_ratings_received-0.csv` | Optional | One column, `five_star_rating`, one integer per row. No date and no trip link, so it can only be shown as a lifetime figure, never per year. |
| `rider_app_analytics-0.csv` | **Ignored** | About 15 MB of app events with GPS lat/lng, device IDs and IP addresses. The app never opens it. Inside a ZIP it is skipped without being decompressed. |

### How to recognise the trips file

Match on headers, not the file name. Normalise each header (lower case, strip
spaces, `_`, `-`, `.`), then require all of:

- a request time: `request_timestamp_utc` or `request_timestamp_local`
- a start time: `begintrip_timestamp_utc` / `_local`
- an end time: `dropoff_timestamp_utc` / `_local`
- a status: `status` (or `is_completed`)

and at least one of `trip_distance_miles` / `trip_distance_km` /
`trip_distance`, `product_type_name`, `city_name`. Analytics files are
recognised by `event_name` + `msg.*` headers and rejected even if renamed.

## Answers

### Timezone

The file carries **both** `*_timestamp_local` and `*_timestamp_utc` for
request, begin and drop-off, plus an IANA `timezone` column
(`Africa/Johannesburg` on every row). Local minus UTC is exactly +2:00 on
every row. Timestamps have no offset suffix (`9999-99-99 99:99:99`).

Decision: use the `_local` columns for hour, weekday, month and year. If a
future export lacks them, convert the UTC column with the row's `timezone`
via `Intl.DateTimeFormat`; if that is missing too, use the device's zone and
flag it. At least one real trip has a different calendar date in UTC than in
local time, so this matters in practice. Durations are always computed from the
UTC pair.

### Distance unit

The header says **miles** (`trip_distance_miles`, also `fare_distance_miles`,
`request_to_begin_distance_miles`). Sanity check against
`trip_duration_seconds`: read as miles, median speed is about 25 km/h with a
top of about 100 km/h, which suits Gauteng city and highway driving. Read as
km, the median would be about 15 km/h. `trip_distance_miles` equals
`fare_distance_miles` on every completed row, and `trip_duration_seconds`
equals drop-off minus begin on the median row.

Decision: convert miles × 1.609344 to km. Accept a `_km` header if one appears.

### Status values

| `status` | `is_completed` | `cancellation_type` | Has begin/drop-off | Meaning |
|---|---|---|---|---|
| `completed` | true | empty | yes | A ride that happened |
| `rider_canceled` | false | `requester_canceled` | no | You cancelled. Some carry a cancellation fee |
| `unfulfilled` | false | empty | no | No driver accepted or arrived |

**Driver cancellations cannot be told apart.** `driver_cancellation_reason` is
empty on every row and no status names a driver cancellation. When a driver
cancels, Uber re-dispatches the same request, so it either ends `completed`
or `unfulfilled`.

### Uber Eats

**No Eats orders in this file.** Eats is exported in a separate folder. The
file does contain **Uber Connect parcel deliveries** (`global_product_name =
RiderItemDelivery`, `product_type_name = Connect`), some completed, some
unfulfilled. You send a parcel but don't ride with it, so it is not a trip.

Decision: exclude rows where the product matches `/eats|delivery|connect|courier/i`
and count them separately. If an Eats CSV is in the upload, count its orders
for the Check screen and never treat them as trips.

### Fares

Present on every row, in one currency (`currency_code = ZAR`), with `_usd`
twins. Relevant columns:

- `client_upfront_fare_local`: the price quoted at request
- `original_fare_local`: the fare before promotions; for cancelled rows it equals `cancellation_fee_local`
- `promotion_local`: negative discount, present on most completed trips
- `tip_amount_local_currency`: almost always empty
- `is_surged` / `surge_multiplier`, `is_cash_trip`, `booking_fee_local`, `service_fee_local`

`original_fare_local + promotion_local` matches the upfront price within R1
on about 80% of completed trips. The rest differ because upfront pricing was
not honoured, or because of rounding or route changes.

Decision: **spent = original_fare_local + promotion_local + tip**, for
completed trips plus cancellation fees, shown as "about R 9 999". Saved from
promotions = −Σ promotion_local. Several currencies → show each currency
separately, never converted.

### Place data

Both kinds exist on every completed row:

- addresses: `begintrip_string`, `destination_string` (street, suburb, city, postcode, country)
- coordinates: `request_*`, `begintrip_*`, `dropoff_*`, `destination_*` lat/lng

Actual drop-off and requested destination are usually within about 15 m of
each other, with a long tail up to a few km (multi-stop trips, being dropped
somewhere else). Many trips have identical `destination_string` for the same place.

Decision: group by **drop-off coordinates** (greedy clustering, 200 m radius,
in config). The cluster's most common `destination_string` provides a short
"street, suburb" label, shown **only** on the Check screen so the person can
name the place. Cards and images use only names the person typed, or neutral
labels ("Stop A"). Addresses and coordinates never leave the parsing layer
except for that one in-app label.

### Data quality

- No exact duplicate rows; no two rows share a request time.
- No zero-distance completed trips, none under 0.1 mile.
- No completed trip is missing a begin or drop-off time.
- No durations ≤ 0, under 60 s or over 3 h; no speed above 130 km/h or below 3 km/h.
- `request_to_begin_duration_seconds` equals begin minus request (to the second).
- `is_scheduled_trip` exists and is false everywhere. It is still honoured: scheduled trips are left out of waiting.
- `eta` has no stated unit and is not used. `wait_duration_minutes` is driver waiting at pickup, not rider waiting, and is not used.
- In the analytics file, a share of `Session_Start_Time_UTC` values are 1970 (epoch placeholder). Not used.
- The ratings file has one column, so Papa Parse reports `UndetectableDelimiter`. Harmless; the parser sets the delimiter explicitly.

Even though the real export is clean, the parser still applies the rules in
`src/lib/config.ts` (duration 60 s–4 h, speed 3–150 km/h, wait 0–90 min) and
reports what it excluded.

### Years

The export spans three local years. The newest is a full year; the oldest
has only a trip or two. So the short card set and the "last year" rules will
both apply to real data.

## Design element → data

| Design element | Columns needed | Available? | Decision: keep, change or drop |
|---|---|---|---|
| **Check:** year tabs | `begintrip_timestamp_local` (or request local for cancellations) | Yes | Keep. Only years with any row; newest selected |
| **Check:** completed trips | `status` | Yes | Keep |
| **Check:** cancelled | `status = rider_canceled` | Yes | Keep, labelled "You cancelled". Add "No driver found" for `unfulfilled` |
| **Check:** "Uber Eats orders, left out" | product columns / separate Eats file | No Eats in this export; Connect parcels are | Change: "Parcels (Uber Connect), left out" when present; Eats row only if an Eats file is in the upload; hide both when zero |
| **Check:** "Fares: Not in this file" | `*_fare_local`, `currency_code` | Yes | Change: "Fares: Found, in ZAR" (or "Not in this file" when absent) |
| **Check:** name regular stops, address labels | drop-off lat/lng, `destination_string` | Yes | Keep. Top 3–4 clusters with ≥ 3 drop-offs; short "street, suburb" label on this screen only |
| **Card 1:** "This year you got in 214 times" | completed trips per local year | Yes | Keep |
| **Card 1:** last year / year before | same, previous years | Yes | Keep; each line only if that year has completed trips |
| **Card 2:** total km | `trip_distance_miles` | Yes (miles) | Keep, converted to km |
| **Card 2:** Joburg–Cape Town comparison | none (fixed table) | Yes | Change: pick from a table of approximate SA road distances, so 20 km to 20 000 km reads true. Label "about" |
| **Card 2:** "You ran out 414 km out" | derived | Yes | Keep as the remainder line, worded per case (short, past halfway, over) |
| **Card 3:** hours riding | begin/drop-off UTC | Yes | Keep |
| **Card 3:** "Just over four full days" | derived | Yes | Keep with variants (minutes, hours, days) |
| **Card 3:** average ride minutes, average km/h | distance, duration | Yes | Keep. Speed = total km ÷ total hours, excluding impossible rows |
| **Card 4:** hour-of-day chart | begin local hour | Yes | Keep |
| **Card 4:** "You run on 7 am and 5 pm" | begin local hour | Yes | Keep with variants: one peak hour, two, or "no fixed hours" when flat |
| **Card 4:** "110 of your 214 trips were in peak traffic" | local weekday + hour | Yes | Keep. Copy changes when peak share is small |
| **Card 4:** busiest day | local weekday | Yes | Keep; ties named together |
| **Card 5:** "31 after 10 pm" | begin local hour 22:00–03:59 | Yes | Keep. Drop the card when there are none |
| **Card 5:** latest weekday, month and time | local start | Yes | Keep |
| **Card 5:** "You left Newtown" | pickup place | Coordinates yes; suburb name not allowed | Change: use the person's own stop name if the pickup is a named stop and places are on; otherwise "You left at 3:42 am". Never a suburb from the address |
| **Card 6:** places list with counts | drop-off clusters + names typed on Check | Yes | Keep. Unnamed places show as "Stop A/B/C" in-app; hidden in images unless "Show my places" is on. Drop the card if no place has ≥ 3 drop-offs |
| **Card 6:** "OR Tambo" | `is_airport_trip` or a typed name | Flag exists, rare | Keep only through what the person types; airport flag used in records, not invented names |
| **Card 6:** "41 rides to work" | name typed as "Work" | Depends on input | Change: say "rides to {top name}"; joke variants only when the names allow them |
| **Card 7:** waiting hours | begin − request (UTC) | Yes | Keep; scheduled trips excluded |
| **Card 7:** "Six minutes a ride" | derived | Yes | Keep with variants |
| **Card 7:** "Drivers cancelled on you 14" | driver cancellation status | **No** | Change: "No driver found" (`unfulfilled`) |
| **Card 7:** "You cancelled on them 9" | `status = rider_canceled` | Yes | Keep |
| **Card 8:** passenger type | derived stats | Yes | Keep. Ordered rules with fallback (below) |
| **Card 8:** tagline "on first-name terms with the M1" | none | Roads not in the data | Change: taglines tied to the type's rule, no named roads |
| **Card 8:** trips, km, late nights, waiting, riding | as above | Yes | Keep. Late nights dropped when zero |
| **Card 8:** "41 rides to work" | named stop | Depends on input | Change: "{n} rides to {top stop name}" only when a stop is named, else replaced by "{n} places you keep going back to" |
| **Share:** summary image | as Card 8 | Yes | Keep |
| **Share:** "Show my places" | typed names | Yes | Keep, off by default |
| **Overview:** trips per month chart | begin local month | Yes | Keep |
| **Overview:** longest ride (places, date, km) | distance, date, stop names | Yes | Keep; route as "{stop} to {stop}" only with typed names, otherwise date only |
| **Overview:** shortest ride | distance | Yes | Keep (same naming rule) |
| **Overview:** slowest ride (km/h) | distance, duration | Yes | Keep; only rides over 1 km, to avoid parking-lot artefacts |
| **Overview:** longest wait | begin − request | Yes | Keep |
| **Landing / GetFile / Waiting / Import / WrongFile / Desktop** | none | n/a | Keep. WrongFile copy driven by the error type |

## Suggested new cards

1. **Spending ("Toll plaza")** — yellow card, tar text, a rectangular toll-gate sign with a big "R 9 999". Lines: "About R 99 a ride", "Promotions took R 999 off", "1 in 4 rides was surged". Only when fares exist. If several currencies, one line each and no total.
2. **Surge** as a line on the spending card rather than a card of its own.
3. **Rating from drivers (lifetime)** — one line on All trips: "Drivers rated you 4.8 over 99 rides (lifetime)". It cannot be per year.

## Passenger types (first match wins)

| # | Type | Rule (thresholds in config) |
|---|---|---|
| 1 | The Night Owl | ≥ 25% of trips late night and ≥ 5 late-night trips |
| 2 | The Peak Hour Regular | ≥ 40% of trips in peak traffic |
| 3 | The Creature of Habit | top stop takes ≥ 35% of drop-offs |
| 4 | The Long Hauler | average trip ≥ 15 km |
| 5 | The Weekend Wanderer | ≥ 45% of trips on Saturday or Sunday |
| 6 | The Short Hopper | average trip ≤ 4 km |
| 7 | The Patient One | average wait ≥ 12 minutes |
| 8 | The Easy Rider | fallback, always applies |

## Distance comparisons (approximate road distances)

Joburg–OR Tambo about 25 km · Joburg–Pretoria about 60 km · Joburg–Polokwane about 320 km ·
Joburg–Mbombela about 350 km · Joburg–Bloemfontein about 400 km ·
Joburg–Durban about 570 km · Joburg–Gqeberha about 1 050 km ·
Joburg–Cape Town about 1 400 km · Cape Town–Durban about 1 650 km.
The closest entry or multiple is chosen ("there and back", "three times over");
below 25 km the copy uses laps of a familiar short trip instead.
