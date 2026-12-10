#!/usr/bin/env bash
# Run locally with Android SDK/JDK17 and a USB-authorized physical phone.
set -euo pipefail
command -v adb >/dev/null || { echo 'BLOCKED: adb unavailable; physical-device acceptance NOT RUN.'; exit 2; }
: "${ANDROID_SERIAL:?Set ANDROID_SERIAL to the physical phone serial from adb devices}"
[ "$(adb -s "$ANDROID_SERIAL" get-state)" = device ]
[ "$(adb -s "$ANDROID_SERIAL" shell getprop ro.kernel.qemu | tr -d '\r')" != 1 ] || { echo 'Emulator is not physical-device evidence'; exit 2; }
mkdir -p .cache/device-acceptance
{
 date -u +%FT%TZ
 git rev-parse HEAD
 adb -s "$ANDROID_SERIAL" shell getprop ro.product.model
 adb -s "$ANDROID_SERIAL" shell getprop ro.build.version.release
 adb -s "$ANDROID_SERIAL" shell getprop ro.build.version.sdk
} > .cache/device-acceptance/environment.txt
npm ci
npm run android:sync
(cd android && bash gradlew --no-daemon connectedDebugAndroidTest)
echo 'Instrumentation completed. NOT full acceptance: complete docs/PHYSICAL-DEVICE.md manual notification/lifecycle checks.'
