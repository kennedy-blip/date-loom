# Date Loom · 1.0.0-build.57 — native reminders preview

Debug-signed Android preview, package `com.dateloom.app`, versionCode 57. Previous tagged releases remain unchanged. Export a backup before uninstalling: CI debug signing keys may differ and uninstalling removes local data.

Adds opt-in Android local reminders through Capacitor Local Notifications 6.1.3. Enable in Settings → Native reminders. Choose a reminder in the event editor or use “remind me 10 minutes before” in Loom Line. Scheduling reconciles saved calendar edits, recurrence exceptions, deletions and disablement; sample events do not notify. Includes a 15-second delivery-test button.

**Limits:** Android may delay inexact alarms; notification settings, DND, battery restrictions and force-stop can prevent delivery. Schedules at most 64 reminders in a rolling 30-day window; reopen at least every 30 days. Event titles appear according to Android privacy settings. No cloud push/email or exact-alarm permission. Web UI clearly indicates native-only availability.

CI gates publication on tests, native compilation, signature/package/version and embedded-assets verification. Physical-device acceptance is NOT RUN: see `docs/PHYSICAL-DEVICE.md`. This preview is not a production/device-certified release. Other previously documented cloud/account limitations remain unchanged.
