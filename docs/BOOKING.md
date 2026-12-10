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

The builder and engine are **not an operational booking service**. The booking drawer uses these primitives for owner-only local availability previews. No public guest route, cloud persistence, publication, authentication, transactional reservation, idempotency enforcement, RSVP workflow, email, or notifications were added. Guest validation alone does not confirm availability or authorize a reservation. Request IDs are only validated, not persisted or deduplicated.

The next increment needs a connected online submission service and public guest UI. That service must recheck availability and reserve atomically (including pending requests), protect owner data, enforce request idempotency, and expose only availability—not private calendar details. Offline guest submissions must remain disabled. A dedicated production backend/project must be selected before cloud provisioning; unrelated projects must not be reused implicitly.
