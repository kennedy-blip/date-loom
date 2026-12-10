# Physical Android acceptance — NOT RUN

No adb executable, attached phone or remote device lab is available in the agent workspace. CI APK compilation and mocked plugin tests are not physical-device evidence. Production merge is gated on the checks below, not just successful APK assembly.

## Preparation

1. Download the build.57 preview APK from its GitHub release after CI publishes it. Export existing calendars before uninstalling; debug signing keys may differ. Record release tag, APK SHA-256, phone model, Android version and test date. Never include passwords/tokens or calendar contents in evidence.
2. With an Android SDK/JDK17 workstation and a USB-authorized **physical phone**, set `ANDROID_SERIAL` from `adb devices`, then run `bash scripts/physical-device-check.sh`. It refuses emulators, builds this checkout and runs instrumentation. Use a disposable calendar: it may require uninstall/reinstall due to debug keys. Instrumentation alone does not pass the manual checks.
3. For testing the published APK, reinstall that exact APK and record its checksum; do not report a locally rebuilt binary as the released APK.

## Required manual evidence (record PASS/FAIL and observations)

- Cold launch the installed APK in airplane mode. Calendar loads and edits survive relaunch.
- Settings → Native reminders → Enable. Deny permission first on Android 13+; app reports denial, no scheduled-success claim. Grant permission through Android settings and retry.
- Tap Test notification in 15 seconds. Background the app and lock the screen. Record actual delivery time (Android may batch inexact alarms); check no sensitive body is exposed contrary to lockscreen settings.
- Create a real (not sample) event a few minutes ahead, Reminder → At event time. Background and lock; verify delivery while offline. Do not force-stop the app (Android suppresses alarms after force-stop).
- Edit the event time before delivery. Old reminder does not fire; replacement does. Delete another scheduled event: it does not notify.
- Create a daily recurring event, delete one occurrence, confirm that occurrence does not notify. Test at least one timezone/DST boundary with a controlled device clock; restore automatic time afterward.
- Disable native reminders. Previously scheduled event notifications do not arrive. Re-enable and check pending future events are restored.
- Reboot with a future reminder pending; unlock device and verify delivery, then reopen and verify status. Android/OEM restrictions may require adjustments; document failures rather than marking them passed.
- Notification tap opens Date Loom. Back navigation, keyboard, rotation, resume and native ICS share/export work without data loss.
- Test Android 13+ and, if supported in deployment, an older physical Android version. Record battery saver/DND/notification-channel settings and delivery delays.

## Boundaries

Reminders are opt-in, local to each device, inexact, and not push/email. Up to 64 notifications within a rolling 30-day window; app launch/resume/hourly-while-open refresh the window. Reopen at least every 30 days for recurring reminders. Samples are excluded. No exact-alarm permission or exemption from Android battery policy is requested. Current implementation displays event titles using private channel visibility. A successful schedule API call does not establish delivery.

## Result

Status: **BLOCKED — physical phone evidence needed**.
Tester/date/model/Android/APK checksum: pending.
Instrumentation result: not run.
Manual checklist: not run.
