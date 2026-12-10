# Date Loom · 1.0.0-build.55

## Android preview — not a production release

Installable, **debug-signed preview APK** with the actual web app embedded in Capacitor 6. Package `com.dateloom.app`, versionCode `55`, Android 5.1/API 22 minimum. This is not Play Store signing and is not a placeholder APK. CI verifies APK signature, package/version metadata and bundled web assets before attaching it to this tag. See `SHA256SUMS.txt` for the APK checksum.

The CI runner's debug signing key is not a durable production identity. A future APK signed with a different key may require uninstalling this preview first; **export calendar backups before uninstalling**, as uninstalling removes local data. Do not use the preview as the only copy of important calendar data.

## Implemented and automatically checked

- Offline day/week/month/agenda calendar, event editing and recurrence-scope edits.
- Natural-language parsing, recurrence/timezone handling, shared JavaScript/Python scheduling vectors.
- Ranked slot finding, explicit-Accept energy optimization, five-store local vault, stamped replica merge and offline pending queue.
- ICS import/export, share codes and printable month exports (within the documented supported subsets).
- Persistent owner-side booking builder with conflict-aware local availability preview.
- Kotlin Android shell and private-cache export/share chooser bridge. These native interactions still require device testing.

## Not completed or device-verified

- Online guest booking, authenticated owner API, atomic reservations, cloud synchronization and notifications are not operational. The shared Supabase project has private foundation tables only. Booking submission remains disabled.
- Workspace roles are local UI modes, not server-authorized RBAC.
- No Android emulator/physical-device acceptance run, native hardware sensors, native reminders, or push notification verification.
- No claim of full Google Calendar/Calendly feature parity, universal recurrence/ICS support, or validated performance targets.
- Optional Python parity API is separate from the APK. Core calendar functionality does not require it.

## Installing

Download `date-loom-1.0.0-build.55-preview.apk`, verify its SHA-256 if desired, and allow installation from your chosen browser/file manager when Android asks. Android may warn about unknown-source/debug apps. The application should open its bundled calendar offline; no hosted website URL is required.
