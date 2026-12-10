# Offline vault and deterministic replica exchange

## What is implemented

- Exactly five IndexedDB stores: `calendars`, `events`, `bookings`, `settings`, `syncQueue`.
- Event rows are per-field LWW registers, not destructive full-table snapshots.
- Every register has an HLC stamp `{ wall, counter, node }`.
- Local event changes, the persistent HLC state, sequence number and outgoing queue operations commit in one IndexedDB transaction.
- Legacy plain events migrate in place on first load. Store names and database version remain compatible; no event table is cleared.
- Local tabs can refresh changes through BroadcastChannel. Each editor-side snapshot is diffed against its own loaded baseline, not the newest shared DB snapshot. This preserves unseen insertions and untouched fields from other tabs.
- Local writes are serialized; failed transactions do not advance the baseline. A later save retries the full remaining intent.
- Full private snapshots can be downloaded/copied and manually merged on another device. No network access is required.
- A transport-injected queue runner supports durable retries, exclusive leases, online/offline pausing, operation-specific acknowledgements and bounded exponential backoff.

## What is NOT connected

There is **no cloud transport, authenticated sync endpoint, remote identity or server acknowledgement in this build**. The application does not call a test/simulator server and does not remove queued operations simply because the browser goes online. The automatic runner is not started without a real transport.

A successful test transport in the automated suite is only a test of the acknowledgement contract; it is not shown as real application sync.

## Merge semantics

- Compare field stamps by physical milliseconds, logical counter, then replica ID using deterministic lexical ordering.
- Observing a remote stamp advances the persistent local HLC. A backward wall-clock jump still produces a strictly newer local stamp.
- If malformed peers reuse the same stamp with different payloads, a canonical JSON tie-break makes the merge deterministic in either direction.
- Field removal is a stamped register tombstone (`deleted: true`), not the absence of a field.
- Event deletion changes a dedicated `$alive` lifecycle register to false. Tombstones are retained. An edit to another field does not resurrect a deleted event; resurrection requires a newer explicit `$alive: true` register.
- A missing event in an imported snapshot never deletes a local event.
- Changed imported records are queued for eventual forwarding. Re-importing an identical snapshot is idempotent and adds no operation.
- Sharing or importing a snapshot is **not** a server acknowledgement. Existing queued operations remain pending.
- The current stamped-replica export covers event records only. Calendar metadata, booking definitions and settings are not yet replicated as CRDT entities.

The pure CRDT merge is associative, commutative and idempotent. The application additionally validates materialized calendar events before committing a batch. For example, independent edits that yield an end before the start are rejected atomically, with no partial data or queue changes. Such a domain-invalid merge requires manual correction and re-export; unconditional automatic conflict repair is not claimed.

## Privacy and consent

Event-only share codes contain live event data without register history. Private replica exports include register values and deletion tombstones, which can retain text from deleted events. The UI warns about this distinction.

Snapshot import first shows record/deletion counts. Applying requires explicit consent to merge fields and honor stamped deletions. Imported data is validated; invalid stamps, prototype field names, unsupported formats and invalid materialized events fail closed. These files are trusted-collaborator exchange, not signed or access-controlled invitations.

## Queue protocol

An operation contains `seq`, unique `opId`, entity/event ID, complete stamped record, creation time, retry count, next-attempt time, last error and an optional upload lease.

1. Claim an eligible operation atomically, with a 30-second lease.
2. Send through an injected real transport, with an abort signal and 20-second acknowledgement deadline.
3. Only `{ ack: operation.opId }` permits acknowledgement of that exact operation.
4. Only the current lease owner may remove or retry it. An expired lease can be reclaimed after a crashed tab.
5. On failure, persist the error/retry count and next attempt. Base delay starts at .5 seconds and doubles, with .75–1.25 jitter, capped at 30 seconds.
6. Offline or missing-transport calls do not consume queue entries.

A future receiver must authenticate requests, deduplicate operation IDs, merge records deterministically and acknowledge only after durable commit. The present queue provides no delivery guarantee until that receiver is built and connected.

## User and Admin surfaces

Sync & Share shows local-save/connection state, pending-change count, filtered ICS/JSON/share export, printable month export, private snapshot export and consent-based import. It never says “synced” without a real connection.

Detailed store names, device HLC, tombstone counts, operation IDs, lease/retry state and queue depth are in **Admin Inspector only**. They do not occupy the calendar surface.

## Verification

`npm test` includes CRDT algebra, rollback/future clocks, concurrent replicas, same-database tabs, rapid saves, migration, atomic rollback, persistence across reopening, lease ownership, exact acknowledgements, offline behavior, backoff, share-code Unicode and script-free printable export tests.

`npm run test:ui` verifies stamped merge consent, calendar display after merge, offline→online connection honesty, queue retention and persistence through application remount, alongside the calendar/Find/Energy integration flows. This uses Happy DOM and fake IndexedDB, not a native device or real browser gesture test.
