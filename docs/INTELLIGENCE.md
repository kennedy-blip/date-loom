# Local scheduling intelligence

Both engines are pure JavaScript with explicit inputs. They neither read the clock nor make network calls. Optional Python mirrors and strict shared-case verification are implemented; see [Python parity](PYTHON-PARITY.md) for the tested scope and runtime limitations. No server is required for offline scheduling.

## LOOM-FIND

`findSlots({ attendees, rangeStart, rangeEnd, duration, bufferBefore, bufferAfter, limit })`

- ISO timestamps or epoch milliseconds for input intervals; output timestamps are canonical UTC ISO.
- Each attendee provides `id`, `name`, `timeZone` (IANA), optional `busy`/`focus` intervals, and weekly `workingHours` keyed by JS weekday (0 Sunday–6 Saturday).
- A working-hours rule is an array of windows, e.g. `{ 1: [['09:00','12:00'], ['13:00','17:00']] }`. Empty hours means unavailable. Omitted hours defaults to Monday–Friday 09:00–17:00.
- Overnight windows and `24:00` endpoints are supported. DST wall-time resolution uses the recurrence layer's gap/overlap policy.
- Merge overlapping busy/focus intervals; subtract them from working windows; intersect all attendees' free windows; generate 5-minute-grid candidates; score and return the top eight by default. Ties choose the earliest UTC start.
- Intervals are half-open: ending at another event's start is not an overlap.
- Candidate buffers must fit inside working hours and stay clear of all busy/focus intervals. `bufferBefore` belongs before the proposed meeting, `bufferAfter` after it.
- Scores expose every weighted term: `3 × working fit + 2 × meeting-energy fit + 1.5 × fairness − 2 × back-to-back − 2.5 × focus adjacency`. The default meeting-energy comfort curve is deliberately broad; it is not a biological measurement or the user's custom optimizer curve.
- Search supports 1–50 attendees and a maximum 93-day range. It does not fetch any external calendars.

### Contradictory supplied golden vector

The prompt's attendee A is busy Tuesday 13:00–15:00 UTC. Its expected result, 14:00–14:45 UTC, overlaps that busy interval. There is no correct implementation satisfying both constraints.

The implementation treats busy as a hard exclusion. The Inspector explicitly discloses this discrepancy and runs two separate checks:

1. With the supplied busy interval, candidates must be at/after 15:00 UTC and end by 16:00 UTC (Berlin's working-day end in January).
2. With busy intervals removed, the highest-ranked common working-hours slot is 14:00–14:45 UTC.

This is not presented as passing the unmodified contradictory expected result.

### Drawer behavior and privacy

The owner's busy and focus intervals include all calendars, even hidden overlays. Other attendees are local availability profiles, not connected accounts. LOOM-CAL base64/base64url share codes and ICS imports are supported. Imported event titles and descriptions are discarded from the free/busy profile. Recurrence, timezone and exclusion dates are retained. Availability profiles save in the existing `settings` IndexedDB store.

“Use this time” opens a prefilled event editor, including attendee metadata. Save remains explicit. An ICS invitation download is available on saved events; no email, push invitation, or RSVP delivery is claimed.

## ENERGY LOOM

`optimizeSchedule({ events, timeZone, rangeStart, rangeEnd, chronotype, controlPoints, seed, iterations })`

- Baseline curve: `clamp(Gaussian(t,10+shift,2) + .7×Gaussian(t,18+shift,2.5) − .55×Gaussian(t,14,1.2))`.
- Chronotype shift ranges from −2 to +2 hours.
- Four optional hand-tuned control points replace the analytic curve with piecewise-linear interpolation. The editor fixes point hours to 06:00, 10:00, 14:00 and 18:00. Pointer and keyboard value adjustment are supported, and settings persist locally.
- High cognitive load matches energy with an extra .5 reward at energy ≥ .7; medium targets .55; low load rewards lower-energy placement.
- Score subtracts .5 for gaps under 15 minutes, .75 for fragmentation gaps of 15–59 minutes, and 3 for focus overlaps. Adjacency is measured within each local calendar day.
- Only `flexible` events move. Pinned, focus, non-flexible and recurring events never move. Existing overlaps can be scored but no new overlap is proposed.
- A deterministic coarse coordinate-placement pass finds safe initial placements across pinned-anchor barriers, followed by 2,000 seeded single-event annealing proposals. Same-day annealing steps use 30–120-minute deltas; adjacent-day proposals use a 30-minute grid. Temperature decays geometrically from 1 to .05. Only the best schedule seen is returned.
- Candidate placements are in 09:00–17:00 weekday working hours, inside the requested week and no farther than one civil day from each event's original date.
- Output includes before/after/delta, ordered proposed moves and explanatory reasons. A proposal does not mutate events.
- Accept validates the original start/end, flexibility, pinning, recurrence, duration conservation and conflicts against the current calendar. A stale/conflicting plan fails atomically. The panel also discards its proposal whenever the input calendar or curve changes.

### Defined energy golden vector

Monday 2025-01-06, UTC; two pinned low-load anchors at 08:00–09:30 and 11:30–12:30, plus flexible high-load “Deep report writing” at 14:00–16:00. Default curve, seed 55:

- Expected report destination: **09:30–11:30**.
- Before score: **1.338676**.
- After score: **1.809586**.
- Improvement: **0.470909**, accepted tolerance ±.01.

Focus block regeneration and invitation auto-handling are still unavailable. The panel says so explicitly.

## Verification

- `npm test`: engine vectors, interval properties, privacy stripping, ICS and stale/conflict protection.
- `npm run test:ui`: Happy DOM + fake IndexedDB integration covering local vault, quick-add recurrence, attendee search, slot-to-editor save, energy proposal and discard. This is **not** a real browser/GPU/native gesture acceptance test.
- Admin Inspector: live JavaScript vector board plus recurrence, five-attendee/week and 40-event optimization timings. These are device-local warm-runtime measurements, not guaranteed cross-device budgets.
- Web CI runs tests, DOM integration and production build with UTC, America/New_York and Africa/Nairobi process timezones.
