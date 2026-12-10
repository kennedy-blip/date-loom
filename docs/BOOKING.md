# Booking increment: availability foundation

Implemented in `src/lib/engines/bookingEngine.js` and `python_time/booking.py`:

- Validated page configuration: slug, host, timezone, date limits (maximum 60-day span), weekly windows, meeting types, duration, before/after buffers and minimum notice.
- Explicit-reference-time availability on a 15-minute UTC grid, clipped to host-local dates and working hours. Busy intervals and existing reservations block slots; half-open boundaries allow exact non-overlap. Caller must supply complete busy/reserved data.
- Host working windows include the buffers. Overnight working windows are supported by the underlying working-hours engine. Guest slots are constrained to one host-local calendar date.
- Guest name/email, stable request ID, UTC slot syntax and required custom-answer validation. Email validation checks syntax only; it does not verify ownership or deliverability.
- A JS mapping helper for pinned calendar events; this does not itself save events or send invitations.
- Seven shared full-output JS/Python vectors with independent expected outputs: ordinary hours, busy conflicts, buffers, date limits, reservations, Nairobi timezone and New York spring DST gap. Additional validation/notice/boundary tests run in each language.

## Persistent builder and preview

`BookingDrawer.svelte` now replaces the hardcoded local-booking preview. Drafts are validated and explicitly saved to the existing IndexedDB settings store (no additional stores). Closing and reopening restores the page, meeting types and custom questions. The builder exposes weekly windows, host timezone, date limits, buffers and notice. Availability expands recurring calendar events, includes focus blocks and invalidates old results when its inputs change. Invalid recurrence expansion fails closed. No preview action creates an event or claims to reserve a slot. Guest submission is visibly disabled. DOM integration tests cover save/restore, multiple meeting types, custom questions, slot previews, invalidation and invalid-timezone errors.

## Not yet enabled

The builder and engine are **not an operational booking service**. The booking drawer uses these primitives for owner-only local availability previews. Public guest UI, cloud-connected owner UI, email and notifications remain unfinished. Later sections describe the newly implemented, but not yet activated, server and database primitives. Guest validation alone does not confirm availability or authorize a reservation. The local preview does not submit request IDs; the new private SQL gateway persists and deduplicates them when called by its trusted server.

The next increment needs a connected online submission service and public guest UI. That service must recheck availability and reserve atomically (including pending requests), protect owner data, enforce request idempotency, and expose only availability—not private calendar details. Offline guest submissions must remain disabled. The user subsequently approved sharing the Aura Tides project; see `SHARED-BACKEND.md`.

## Transactional booking increment (2026-12-10)

Implemented server-only modules:

- `src/lib/api/bookingService.js`: owner identity is obtained from an injected verified bearer-token authenticator, not a client-supplied actor. Explicit publication, version-checked busy-snapshot replacement, owner-scoped lists/status changes, filtered public availability and opaque-token receipts. Guest validation and working-hour/DST checks reuse the JS engine. Public receipts omit guest name/email/answers and internal owner data.
- `src/lib/api/bookingHTTP.js`: Supabase Auth verification separate from privileged SQL transport, mandatory durable admission before public actions, 192 KiB bounded request bodies, JSON/method validation, bearer-only authentication, no-store responses and sanitized transport errors. No cookies or service keys are exposed to the browser.
- `supabase/functions/dateloom-booking/index.js`: JavaScript-only Edge runtime entry. `npm run build:booking-api` bundles server code into ignored `.cache/booking-api/`; this does **not** deploy it.
- Migration 002: service-only SQL gateway; page-row locking serializes reservations and status updates, compares the computed page revision under lock, rechecks busy/reserved conflicts and notice, and binds retries to the original payload. Snapshot replacement is transactional and stale snapshots (10 minutes) reject new bookings. Confirmed/pending requests block new reservations; terminal statuses cannot be reactivated.
- Migration 003: separate-transaction guest admission, capped at 120 requests per minute per existing page. One bounded counter per page, not arbitrary visitor-generated records. This is a basic shared-resource limit, **not** DDoS protection, identity verification or protection against targeted exhaustion of a page's quota.

Migrations 002 and 003 were applied to the approved shared project. Live metadata confirms both SQL functions are security-invoker, executable by `service_role`, and not executable by `anon` or `authenticated`. No existing Aura tables or shared Auth settings were changed.

Automated tests execute the migrations and service flows against PGlite's embedded PostgreSQL engine, including role grants, transactional rollback, overlapping/new-slot attempts, idempotency, owner isolation, terminal states, stale/unpublished pages and durable quota reset. HTTP tests verify token handling, validation and secret-error filtering. PGlite is single-connection: these are **not** multi-connection PostgreSQL lock-contention/load tests or deployed guest acceptance.

### Remaining activation gates

At the initial checkpoint, the Edge Function was **not deployed** and the web builder still has no cloud sign-in/publication wiring or public guest route. Public submission remains disabled. These implementation primitives must not be presented as working end-to-end online booking yet. Before activation: deploy the reviewed function, wire account/session handling without changing Aura's shared Auth configuration implicitly, implement the guest/receipt UI and explicit calendar reconciliation, and run real HTTP plus multi-connection conflict tests. Snapshot-based conflict checking cannot see offline calendar changes that were never uploaded; automatic cloud sync is a separate unfinished feature.


## Latest deployment status (2026-12-10)

The `dateloom-booking` Edge Function is now deployed (version 3) in the approved shared project. Its server-only bundle uses managed Supabase environment keys; no keys were retrieved or checked in. The initial remote-source-import deployment failed to boot and was replaced by a self-contained JS bundle. Anonymous deployed checks then verified method rejection, CORS, owner authentication requirement, JSON validation and missing-page admission. The oversized-body check timed out; cancellation handling was corrected, and all seven deployed checks passed in run `48464496413` (8 seconds total job duration). A regression test now covers streams whose cancellation promises never settle. This is not a full booking success test. The owner sign-in/publication UI, public guest route, calendar reconciliation and real multi-connection reservation acceptance remain unfinished. The in-app guest submit button remains disabled, and the tagged APK is unchanged.

Current local validation: 184 Node tests, 12 Python unittest methods, DOM integration, production web build and server bundle build pass. The deployed smoke checks cover anonymous boundary behaviour only, not successful authenticated booking or full device acceptance.
