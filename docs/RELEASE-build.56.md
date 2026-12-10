# Date Loom · 1.0.0-build.56

## Updated Android preview

Debug-signed APK, package `com.dateloom.app`, versionCode 56, minimum Android API 22. Contains the current calendar and owner/guest booking frontend, including explicit publication consent, interrupted-request receipt recovery and explicit confirmed-booking import. Network booking uses the isolated Date Loom gateway in the approved shared Supabase project; offline calendar use does not require the server.

Public web: https://date-loom-kmokaya864-5310.vercel.app

CI must verify tests, signature, package/version and bundled assets before publishing this release. Build.55 is preserved unchanged. Check `SHA256SUMS.txt` beside the APK.

**Back up your calendar before installation.** CI debug signing keys are not a durable production identity; Android may reject an update signed with a different key. Uninstalling removes local data. This is not Play Store signing or certification.

## Verified versus outstanding

- Public app/guest shell, generated service worker, production JavaScript and deployed Python 3.12 full golden outputs passed anonymous HTTP checks on 2026-12-10 (run 48467768816).
- Automated booking tests include transactional SQL, owner authentication boundaries, idempotency and frontend retry recovery. These are not a successful real-account production booking test.
- Owner login requires an existing account; signup/account recovery onboarding is not implemented. Never share your password or tokens in chat.
- No remote calendar CRDT transport, native scheduled notifications, push/email delivery, automatic focus regeneration or full Google Calendar/Calendly parity.
- Native share/lifecycle, offline cold start, accessibility/performance and real-device acceptance remain unverified.
