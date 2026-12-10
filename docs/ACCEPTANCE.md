# Build 55 acceptance ledger

This ledger distinguishes shipped code, automated checks and unfinished acceptance. A green build does not mean every requested feature is complete.

## Verified locally

- JavaScript-only tracked application/configuration sources; zero-TypeScript build guard.
- 163 Node tests, including shared JS/Python full-output fixtures, seeded scheduling cases, recurrence scopes, conflict/buffer checks, CRDT merge and vault queue behavior.
- 12 Python unittest methods; local interpreter is Python 3.11.2, not the requested 3.12. The GitHub UTC/New York/Nairobi matrix passed on Python 3.12 (run 48460978299).
- Happy DOM integration: calendar CRUD path, Find, explicit energy proposals, private replica consent/reload, honest offline/online queue states, persistent booking builder and availability preview, Inspector missing-service/verified-fixture/offline states. This is not browser/device testing.
- Vite production build and bundled-font precache.
- Capacitor sync embeds the actual production web assets in the native project.
- Kotlin bridge source and JS bridge contract tests for cache-scoped export/share. Native compilation passed in Android CI; device operation remains unverified.
- Production npm dependency audit has zero reported vulnerabilities. Development dependencies retain advisories in the mandated legacy Vite/Capacitor tooling; no blanket audit-clean claim.

## Cloud state

- User authorized sharing the `aura-tides` Supabase project.
- Private `dateloom` schema and three tables are applied; RLS enabled and browser roles denied schema/table access (live metadata checked).
- Existing Aura tables remain present with RLS enabled; no existing app data or Auth settings changed. Full Aura regression tests have not been run.
- No secure owner/guest API or frontend cloud connection yet. Local draft save is not publication and online status is not synchronization.

## Android release gate

The `Android preview APK` workflow must successfully build and verify a debug-signed APK before publishing `v1.0.0-build.55`. Signature/package/version/bundled-assets checks are required. No placeholder APK or unbuilt download is acceptable. The APK is a sideload preview, not production signing or Play Store certification. No physical-device or emulator acceptance has been performed in this workspace.

## Open acceptance items

- Authenticated owner API and account lifecycle, app-scoped authorization in the shared Auth tenant.
- Public guest route, opt-in publication, rate limiting/abuse protection, atomic reservation recheck, enforced idempotency, confirmation/decline/cancellation, confirmation-to-calendar reconciliation.
- Remote CRDT transport and server-side RBAC; local workspace modes do not enforce server authorization.
- Notifications/reminders, automatic focus regeneration, actual hardware sensor permissions/plugins, device lifecycle/keyboard/file-picking/link behavior.
- Native device acceptance, offline cold start/reload under airplane mode, install/update signing continuity.
- Browser end-to-end drag/resize/multitab tests, accessibility review, GPU/GLSL checks and measured performance targets.
- Broader recurrence/parser/ICS coverage beyond documented supported subsets; full Google Calendar/Calendly parity is not claimed.
- Production web/API deployment and deployed end-to-end verification.

Use the release notes and in-app honest-status labels to communicate these limitations. Do not convert this ledger to all-green based only on unit tests or successful APK assembly.

## Published preview evidence

On 2026-12-10, Android CI run `48460978259` succeeded at commit `736dcf2816bba3651ee7b15c4e780fe32e0973c0`. Tag `v1.0.0-build.55` points to that commit. The public prerelease contains `date-loom-1.0.0-build.55-preview.apk` (3,919,006 bytes), `SHA256SUMS.txt` and `apk-badging.txt`. CI verified the debug APK signature, package `com.dateloom.app`, versionCode 55, versionName `1.0.0-build.55`, and bundled app assets. The later device-test source corrects the template package assertion and checks bundled app assets, but has not run on a device.


## Current booking backend work (after the tagged APK)

The current branch adds tested owner/guest service logic, HTTP authentication/validation boundaries, service-only transactional reservation/status SQL, and durable per-page admission. The two new migrations are applied; live role/privilege metadata passed. Node tests now include embedded PostgreSQL execution, not just mock-store tests. This does not close the public-booking acceptance item: frontend cloud/session/guest flows are not connected, and true multi-connection/deployed acceptance remains outstanding. The existing tagged APK is unchanged and still contains the local-only builder.


## Latest deployment status (2026-12-10)

The `dateloom-booking` Edge Function is now deployed (version 3) in the approved shared project. Its server-only bundle uses managed Supabase environment keys; no keys were retrieved or checked in. The initial remote-source-import deployment failed to boot and was replaced by a self-contained JS bundle. Anonymous deployed checks then verified method rejection, CORS, owner authentication requirement, JSON validation and missing-page admission. The oversized-body check timed out; cancellation handling was corrected, and all seven deployed checks passed in run `48464496413` (8 seconds total job duration). A regression test now covers streams whose cancellation promises never settle. This is not a full booking success test. The owner sign-in/publication UI, public guest route, calendar reconciliation and real multi-connection reservation acceptance remain unfinished. The in-app guest submit button remains disabled, and the tagged APK is unchanged.

Current local validation: 184 Node tests, 12 Python unittest methods, DOM integration, production web build and server bundle build pass. The deployed smoke checks cover anonymous boundary behaviour only, not successful authenticated booking or full device acceptance.

## Current frontend booking increment

Owner sign-in, explicit publication/unpublication, request confirmation/status UI, public guest/receipt route and explicit calendar reconciliation are now implemented on the branch. Client tokens are memory-only, publication includes explicit busy-data consent, and interrupted guest submissions retain their idempotency token. Added unit and synthetic DOM scenarios pass; this is not yet a successful real-account/deployed booking acceptance run. Signup/account onboarding, permanent web hosting and native-device acceptance remain open. The existing APK release tag is preserved and is not silently replaced with a different commit's assets.

## Superseding status — build.56 preparation (2026-12-10)

Earlier entries above are historical, not current feature status. The owner/guest frontend is connected and guest submissions are enabled with connectivity requirements. There are four isolated Date Loom tables and three applied migrations. Shared Aura settings/data were not changed.

Production deployment `dpl_BfJ7LyVvRjbcjZePy6KyyidTWXuQ` serves commit `68805eb` with Node 22 and Python 3.12 at https://date-loom-kmokaya864-5310.vercel.app. After the owner disabled Vercel Authentication, anonymous run `48467768816` passed public app shell, guest route shell, JavaScript asset, generated service worker and independent JavaScript/deployed Python golden output checks. This is HTTP acceptance, not interactive browser acceptance or authenticated booking success.

Build.56 is being prepared to ship the new frontend without modifying the immutable build.55 release. Publication is gated by Android CI; preparation alone is not proof of an APK release. Remote CRDT, notifications, account onboarding and device acceptance remain open.

## Build.56 published evidence

Android run `48467962208` passed and published `v1.0.0-build.56` from application commit `3e3402eb31348d324eb52f804a184e59bc30c8d9`. APK size is 3,928,922 bytes; signature/package/versionCode 56/bundled assets checked by CI. The UTC/New York/Nairobi web matrix `48467962233` passed. Production deployment `dpl_Aha4w9UgiLcSNdhg77qXFkKJWi3U` is READY and promoted with this same application commit. Anonymous production web/Python parity recheck `48468268668` passed. Node tests now total 190, including stable public guest-link encoding for native clients. No real-account production booking or device test is implied by these results.

## Build.57 native reminders scope

Implemented opt-in Capacitor Android local notifications, permission denial handling, saved-event reconciliation, recurring exceptions, edit/delete/disable cancellation, 30-day/64-notification limits and a delivery-test button. 194 Node tests plus synthetic DOM and production build pass locally. Plugin source includes Android notification permission and boot restoration receiver; actual reboot/delivery behavior remains unverified. `docs/PHYSICAL-DEVICE.md` and `scripts/physical-device-check.sh` define the physical acceptance gate. No adb/phone is available in this workspace. Production merge must not be described as device-accepted without that evidence.
