# Optional Python parity service

## Current scope

All four time algorithms now have Python mirrors:

| JavaScript | Python |
| --- | --- |
| `rruleEngine.js` | `python_time/rrule.py` |
| `chronoParse.js` | `python_time/chrono.py` |
| `slotFinder.js` | `python_time/slots.py` |
| `energyOptimizer.js` | `python_time/optimizer.py` |

`wallClock.js` is mirrored by `python_time/wall_clock.py`. Both resolve an overlap to its first instant, a gap to the first valid local minute, and recurrence from wall-clock dates rather than UTC-day arithmetic. The month-end clamp is the intentional Date Loom policy, not RFC invalid-date skipping.

The frontend never depends on Python to create/edit events, find slots, optimize, export, or work offline. `npm run build` does not invoke Python. Python is used for independent verification, not as a fallback required by the calendar.

## Reproducible checks

`python_time/tests/golden_vectors.json` is the shared, reference-anchored case set. It contains **37 cases**, including the 12 displayed golden checks. The cross-language tests compare **full normalized outputs**, not just the expected/displayed projections. Another 32 seeded scheduling cases exercise a range of loads, curves, IDs, busy intervals and buffers.

Comparison canonicalizes JSON object-key order and normal JSON numeric representation; it does not apply a numerical epsilon to hide mismatches. Optimizer scores are rounded to six decimal places by the algorithm itself. Both optimizers use the same 32-bit LCG and deterministic UTF-16 lexical tie-breaking rather than host-specific locale sorting.

Golden expectations remain independent assertions where supplied. The contradictory 14:00 busy-slot specification remains disclosed: the implementation refuses to double-book attendee A and separately checks the clean 14:00 overlap with the busy interval removed.

The checked contract uses explicit IANA timezones and ISO UTC instants or specified local wall times. The JavaScript parser's convenience default is the browser's zone; the Python parser's default is UTC, so portable callers must supply a timezone. Output parity outside the tested valid-input domain, across different future timezone releases or floating-point implementations, is not universally asserted.

## Runtime and timezone data

The deployment target is **Python 3.12**, configured in `.python-version`, `pyproject.toml` and GitHub Actions. The current sandbox provides Python **3.11.2**. Local checks were actually executed on that version; this is explicitly displayed in the Inspector and is not represented as a 3.12 acceptance result.

`requirements.txt` pins `tzdata==2026.6`. Python prefers this bundled wheel via `zoneinfo.reset_tzpath(())`. If it is absent, the service truthfully reports a system-zoneinfo fallback. JavaScript uses the browser's `Intl` timezone data. Different timezone releases can cause a real mismatch; the Inspector must show that mismatch instead of masking it.

## Local setup

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm ci
npm run dev:api  # 0.0.0.0:8000
npm run dev      # 0.0.0.0:5173
```

The Node helper uses `PYTHON` if set, then `.venv/bin/python` if present, then `python3`. Use `PYTHON=python3.12` to select an installed 3.12 interpreter.

Browser requests use relative `/api/dateloom?action=parity`; Vite proxies them to the Python process. Browser code never calls localhost to reach the sandbox backend. Production `vercel.json` describes the Vite output plus Python function and bundled engine files. Deployment on Vercel has **not** been performed or verified in this session.

## HTTP API (read-only)

- `GET /api/dateloom?action=health`: honest service/runtime capabilities.
- `GET /api/dateloom?action=parity`: execute the 12 built-in golden fixtures using actual Python mirrors; return complete results, fixture inputs, timings and runtime/tzdata metadata.
- `POST`: **501**, not a fake booking or sync confirmation.

There is no user-supplied compute endpoint. HTTP runs only built-in fixtures, with no user calendar/account data in the request. Responses are `no-store`, and the production service worker explicitly excludes `/api/` paths. No stale cached verification should appear as live Python parity.

The client verifies fixture version, engine/input identity, unique/complete IDs, each independent golden expectation, and every full JS/Python output. It ignores server-reported passing flags as proof. Missing service, HTML SPA fallback, offline state, timeouts, malformed/stale fixtures and actual mismatches are all explicit non-success states.

The endpoint is public/read-only fixed test data. The local Admin role selector is not authentication; no private calendar synchronization or booking writes are exposed by this API.

## Verification commands

```sh
npm test              # Node engine/storage/client tests + strict Python comparisons
npm run test:python   # Python unittest: engines, expectations, validation and real HTTP handler
npm run test:ui       # DOM integration, including unavailable/verified/offline Inspector states
npm run build         # JS-only production build + zero-TypeScript guard + offline precache
```

The Inspector's successful UI fixture in the Happy DOM suite is clearly synthetic test data. Actual Python output and real HTTP behavior are checked separately by the Node/Python suites. Real-browser/GPU/native acceptance and Python 3.12 execution in the current sandbox are not claimed.

## Still unfinished

Authenticated cloud sync, production guest booking, native Kotlin alarms/widgets, installable APK/download pipeline and WebGL/motion parity remain separate unfinished work. This service does not silently pretend to provide any of them.
