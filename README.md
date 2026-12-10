# Date Loom · build 56

A calendar-first Svelte 5 / JavaScript web application. No TypeScript or date libraries.

## Current downloads and verification

- [Public web app](https://date-loom-kmokaya864-5310.vercel.app)
- [Build.56 Android preview and checksums](https://github.com/kennedy-blip/date-loom/releases/tag/v1.0.0-build.56) — debug-signed, package `com.dateloom.app`, versionCode 56. Export backups before any uninstall; CI debug signing keys may differ between builds.
- Build.56 app commit: `3e3402eb31348d324eb52f804a184e59bc30c8d9`. Android run `48467962208` and web timezone matrix `48467962233` succeeded. Anonymous deployed web/Python parity run `48468268668` passed after production promotion.
- 190 Node tests and synthetic owner/guest UI scenarios pass; CI also runs Python 3.12 tests. See [acceptance ledger](docs/ACCEPTANCE.md) for evidence and limits.
- Not finished: real-account production booking acceptance, account onboarding, remote calendar CRDT transport, native reminders/push, and real-device acceptance. Successful builds do not establish full Google Calendar/Calendly parity.

Older build.55 release references below are historical; that release was preserved unchanged.

## Run

```sh
npm ci
npm run dev
npm test
npm run test:python
npm run test:ui
npm run build
```

## Implemented

- Responsive dark workspace, four live-switchable appearances, mobile frame preview.
- Day/week/month/agenda, current-time line, week navigation and mini calendar.
- Local event creation, editing, deletion, drag-create, drag-to-move, pointer/keyboard edge-resize, calendar overlays, title search.
- Reference-anchored natural-language quick entry: weekdays, relative/explicit dates, times, durations, recurrence, reminders, attendee and video metadata; parse errors stay inline.
- Exactly five IndexedDB stores; events persist as per-field HLC/LWW registers, with retained deletion tombstones and a transactionally durable outgoing queue. Production service worker precaches the built app and bundled fonts for offline reuse.
- DST-safe wall-clock recurrence engine (daily/weekly/monthly/yearly, interval, count, inclusive until, BYDAY/ordinals, BYMONTHDAY, BYMONTH, BYSETPOS, WKST). Series display plus this/following/all editing and deletion.
- ICS round-trip with preserved metadata AND standard RRULE, TZID, EXDATE and reminder properties. UTF-8 line folding, basic external VEVENT import, JSON export and validated calendar share codes.
- Local booking builder/booking preview; ranked multi-attendee availability search with DST, buffers, supplied free/busy imports and focus exclusion.
- Energy curve/chronotype editor, cognitive-load and pinning controls, seeded energy-scored optimizer with before/after scores, explicit Accept/Discard and stale-plan protection.
- Persistent attendee profiles and curve settings, plus downloadable saved-event ICS invitations with stable Jitsi URLs (no message delivery).
- Consent-based private replica exchange, concurrent-tab-safe event diffs, legacy event migration, a transport-injected retry/acknowledgement runner, and Admin-only sync diagnostics. Cloud transport is explicitly not connected.
- Per-calendar exports, base64url share envelopes, and printable month HTML.
- Jitsi links, settings permission requests, download/export drawer, honest capability inspector.
- Live vectors for all four JS engines plus recurrence, slot search and energy benchmarks in Admin Inspector. Optional actual Python parity, including runtime/tzdata metadata and offline/unavailable states. The contradictory original slot vector is explicitly disclosed.
- Python mirrors for recurrence, parser, slot finding and optimizer; shared golden vectors, strict full-output cross-language tests and a read-only fixed-fixture API.
- Zero-TypeScript source guard, 189 Node engine/storage/parity/client/API/database tests plus 12 Python unittest methods, DOM integration harness, timezone-matrix web CI artifacts.

## Not complete / not claimed

This is an initial web implementation, not completion of all seven requested phases. Full RFC 5545 coverage beyond the supported recurrence subset, exhaustive natural-language parsing, authenticated cloud transport and automatic remote sync, deployed-account guest-booking acceptance, WebGL shaders, native exact alarms/widgets, production-signed Android distribution is not implemented (a debug-signed preview APK and APK CI are available). Focus blocks exclude scheduling suggestions and optimizer moves but do not auto-regenerate. Automatic invitations/RSVP delivery are not implemented. The role selector is a local preview, not security authorization. No cross-device performance budget, real-browser gesture verification, or native-device acceptance is asserted. DOM integration is verified with Happy DOM and fake IndexedDB, not a real browser. Recurrence expansion has bounded output and a 20,000-period safety horizon; month-end recurrence intentionally clamps from the original day as requested, rather than RFC invalid-date skipping. All-series edits retain existing explicit exception instants. Offline availability requires an initial successful production visit and browser storage retention. Fonts are bundled locally rather than fetched from Google.

Development dependency audit reports advisories in legacy Vite 5 and Capacitor 6 tooling. The requested Vite 5 stack is retained; production runtime dependency audit is clean. Do not expose the development server as a production service.

See [offline/CRDT documentation](docs/OFFLINE-SYNC.md) for merge semantics, consent, limitations and the queue acknowledgement contract.

See [local intelligence documentation](docs/INTELLIGENCE.md) for algorithm details, the defined energy vector, safety constraints, and the supplied slot-vector discrepancy.

See [Python parity documentation](docs/PYTHON-PARITY.md) for setup, tested contracts and the live endpoint. Python targets 3.12 in CI/deployment configuration; the sandbox verification actually ran on 3.11.2; the GitHub timezone-matrix CI passed on Python 3.12. Python is required for parity tests, never for the web build or offline calendar.

The CI intentionally builds a web artifact only; it does not publish a fake APK or claim native verification.

## Android preview and release

The Capacitor 6 Android project is in `android/`, with Kotlin entry point and a private-cache calendar export/share bridge. Run `npm run android:sync` to build and embed the web app. With JDK 17 and Android SDK 34 installed, `npm run android:apk` builds a debug-signed preview (`com.dateloom.app`, versionCode 55). Use the checked-in Capacitor launcher: it adapts Capacitor 6's legacy default import to the patched tar dependency.

The **Android preview APK** GitHub workflow runs feature tests, builds the APK, verifies signature/package/version/embedded assets, uploads artifacts and publishes prerelease tag `v1.0.0-build.55` only after success. It does not overwrite an existing release. The download drawer links to that release, not a pretend APK. See `docs/RELEASE-build.55.md` for signing limitations and unfinished features. No native-device verification is claimed.

Published preview: [v1.0.0-build.55](https://github.com/kennedy-blip/date-loom/releases/tag/v1.0.0-build.55). APK assembly, signature, package/version and embedded assets passed in [Android CI](https://github.com/kennedy-blip/date-loom/actions/runs/48460978259). This does not establish native-device acceptance.

The current branch also contains a server-only booking gateway and HTTP boundary with embedded PostgreSQL tests; its private SQL migrations are applied, and the Edge Function is deployed with anonymous HTTP boundary smoke checks passing; owner/guest UI is now connected on the branch, with live-account end-to-end acceptance still pending. See [booking activation gates](docs/BOOKING.md). This work is newer than the tagged preview APK.

Booking now has a memory-only owner login, explicit publication, guest route/private receipt, and explicit calendar reconciliation. Use an existing shared-project account; registration and permanent web hosting are not configured. Synthetic UI tests are not a claim of a real-account booking test. See `docs/BOOKING.md` for activation limitations and the 10-minute availability-snapshot expiry.
