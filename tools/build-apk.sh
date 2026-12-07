#!/usr/bin/env bash
# Builds the Android app (Capacitor wrapper around the web app).
#
# Default: a debug build (tests, local use) in build-apk/rat-tracker.apk, signed
# with this machine's own debug key; it never installs over the published app.
# ANDROID_UNSIGNED_RELEASE=1: a non-debuggable release build, left unsigned in
# build-apk/rat-tracker-unsigned.apk. Signing happens in a separate CI job
# (tools/sign-apk.sh) that never runs any of the build's third-party code.
#
# GYM_CLOUD_URL / GYM_CLOUD_KEY point a test build at another Supabase project.
# SKIP_GRADLE=1 stops after preparing the Android project.
set -euo pipefail

APP_NAME="Gym Tracker"
APP_ID="com.roguelineage.rattracker"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/build-apk"
RELEASE="${ANDROID_UNSIGNED_RELEASE:-0}"

cd "$ROOT"
rm -rf "$OUT" && mkdir -p "$OUT/www"
cp index.html Version manifest.json cloud-config.js rest.png snake-loading.gif snake-still.png icon-192.png icon-512.png icon-192-maskable.png icon-512-maskable.png "$OUT/www/"
cp -r css js vendor fonts "$OUT/www/"

# Test builds can point the app at another Supabase project (e.g. the local one).
# The page's Content-Security-Policy is widened to that address only.
if [ -n "${GYM_CLOUD_URL:-}" ]; then
  node - "$OUT/www" <<'NODE'
const fs = require('fs'), path = require('path');
const dir = process.argv[2], url = process.env.GYM_CLOUD_URL, key = process.env.GYM_CLOUD_KEY || '';
fs.writeFileSync(path.join(dir, 'cloud-config.js'), `window.GYM_CLOUD_CONFIG = ${JSON.stringify({ url, anonKey: key })};\n`);
const ws = url.replace(/^http/, 'ws');
const file = path.join(dir, 'index.html');
fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/connect-src 'self'/, `connect-src 'self' ${url} ${ws}`));
console.log('cloud-config.js ->', url);
NODE
fi

# Play handles its own updates. Direct builds check the public release metadata and
# install the new APK in the app (one tap on Update, then Android's Install).
DISTRIBUTION="${ANDROID_DISTRIBUTION:-github}"
case "$DISTRIBUTION" in
  github) sed -i "s|connect-src 'self'|connect-src 'self' https://api.github.com|" "$OUT/www/index.html" ;;
  play) sed -i 's|</head>|<meta name="android-distribution" content="play"></head>|' "$OUT/www/index.html" ;;
  *) echo "Unknown ANDROID_DISTRIBUTION" >&2; exit 1 ;;
esac

# Plain-http backends (the local test database) need cleartext; other builds never allow it.
CLEARTEXT=false
case "${GYM_CLOUD_URL:-}" in http://*) CLEARTEXT=true ;; esac
DEBUGGABLE=true
if [ "$RELEASE" = 1 ]; then DEBUGGABLE=false; CLEARTEXT=false; fi

cd "$OUT"
# Exact versions from a committed lockfile; install scripts are not needed.
cp "$ROOT/tools/android/package.json" "$ROOT/tools/android/package-lock.json" .
npm ci --no-audit --no-fund --ignore-scripts

cat > capacitor.config.json <<JSON
{
  "appId": "$APP_ID",
  "appName": "$APP_NAME",
  "webDir": "www",
  "backgroundColor": "#0d0e10",
  "android": { "backgroundColor": "#0d0e10", "adjustMarginsForEdgeToEdge": "auto", "webContentsDebuggingEnabled": $DEBUGGABLE },
  "server": { "androidScheme": "https", "cleartext": $CLEARTEXT }
}
JSON

npx cap add android
if [ -f "$ROOT/tools/android/google-services.json" ]; then cp "$ROOT/tools/android/google-services.json" android/app/google-services.json; fi
npx cap sync android
cat >> android/app/build.gradle <<'GRADLE'

dependencies { implementation "com.google.firebase:firebase-messaging:24.1.0" }
GRADLE

RES="android/app/src/main/res"

# --- Dark launch screen + window (no white flash) ---
cat > "$RES/values/styles.xml" <<'XML'
<?xml version="1.0" encoding="utf-8" ?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.NoActionBar">
        <item name="android:windowBackground">#0d0e10</item>
        <item name="android:statusBarColor">#0d0e10</item>
        <item name="android:navigationBarColor">#0d0e10</item>
    </style>
    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:background">@null</item>
        <item name="android:windowBackground">#0d0e10</item>
        <item name="android:statusBarColor">#0d0e10</item>
        <item name="android:navigationBarColor">#0d0e10</item>
    </style>
    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="windowSplashScreenBackground">#0d0e10</item>
        <item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher_foreground</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
        <item name="android:background">#0d0e10</item>
    </style>
</resources>
XML
cat > "$RES/values/ic_launcher_background.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0d0e10</color>
</resources>
XML

# --- Launcher icons (pre-rendered from icon-512*.png, committed in tools/android/res) ---
cp -r "$ROOT/tools/android/res/." "$RES/"

# --- Native plugins ---
PKG_DIR="android/app/src/main/java/$(echo "$APP_ID" | tr . /)"
test -f "$PKG_DIR/MainActivity.java" || { echo "ERROR: MainActivity.java not found in $PKG_DIR" >&2; exit 1; }
cp "$ROOT/tools/android/WorkoutStatusPlugin.java" "$ROOT/tools/android/WorkoutStatusService.java" "$PKG_DIR/"
cp "$ROOT/tools/android/KeyboardLayout.java" "$ROOT/tools/android/ProgressPhotoPlugin.java" "$ROOT/tools/android/ChatPushPlugin.java" "$ROOT/tools/android/ChecklistReminderReceiver.java" "$PKG_DIR/"
mkdir -p "$RES/drawable" "$RES/raw"
cp "$ROOT"/js/audio/rest_*.wav "$RES/raw/"
# Monochrome ouroboros notification glyphs come from tools/android/res/drawable-*.


cat > "$PKG_DIR/MainActivity.java" <<'JAVA'
package com.roguelineage.rattracker;

import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WorkoutStatusPlugin.class);
        registerPlugin(ProgressPhotoPlugin.class);
        registerPlugin(ChatPushPlugin.class);
        super.onCreate(savedInstanceState);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        KeyboardLayout.install(this);
    }
}
JAVA

# In-app updater (GitHub builds only; Google Play doesn't allow apps to install APKs).
if [ "$DISTRIBUTION" = github ]; then
  cp "$ROOT/tools/android/ApkUpdaterPlugin.java" "$PKG_DIR/"
  sed -i '/registerPlugin(WorkoutStatusPlugin.class);/i\        registerPlugin(ApkUpdaterPlugin.class);' "$PKG_DIR/MainActivity.java"
  grep -q 'registerPlugin(ApkUpdaterPlugin.class)' "$PKG_DIR/MainActivity.java" || { echo "ERROR: updater plugin not registered" >&2; exit 1; }
fi

# Camera capture shares only its dedicated cache directory.
MANIFEST="android/app/src/main/AndroidManifest.xml"
node - "$MANIFEST" <<'NODE'
const fs = require('fs');
const file = process.argv[2];
let xml = fs.readFileSync(file, 'utf8');
xml = xml.replace('<application', `<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />
    <uses-permission android:name="android.permission.VIBRATE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
    <application`);
xml = xml.replace('</application>', `<meta-data android:name="firebase_messaging_auto_init_enabled" android:value="false" />
    <meta-data android:name="firebase_analytics_collection_enabled" android:value="false" />
    <service android:name=".WorkoutStatusService" android:exported="false" android:foregroundServiceType="specialUse">
        <property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="User-started workout stopwatch, set progress and rest countdown while using other apps" />
    </service>
    <receiver android:name=".ChecklistReminderReceiver" android:exported="false" /></application>`);
fs.writeFileSync(file, xml);
NODE
if grep -q 'android:windowSoftInputMode=' "$MANIFEST"; then
  sed -i 's/android:windowSoftInputMode="[^"]*"/android:windowSoftInputMode="adjustResize"/g' "$MANIFEST"
else
  sed -i '0,/<activity/s//<activity android:windowSoftInputMode="adjustResize"/' "$MANIFEST"
fi
grep -q 'android:windowSoftInputMode="adjustResize"' "$MANIFEST" || { echo "ERROR: keyboard resize mode missing"; exit 1; }
grep -q "fileprovider" "$MANIFEST" || { echo "ERROR: manifest has no fileprovider" >&2; exit 1; }
UPDATE_PATH=''
if [ "$DISTRIBUTION" = github ]; then
  # The installer intent needs this permission, and the file provider shares only the update folder.
  grep -q "REQUEST_INSTALL_PACKAGES" "$MANIFEST" || sed -i '0,/<application/s##<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n    <application#' "$MANIFEST"
  grep -q "REQUEST_INSTALL_PACKAGES" "$MANIFEST" || { echo "ERROR: could not add REQUEST_INSTALL_PACKAGES to the manifest" >&2; exit 1; }
  UPDATE_PATH='    <cache-path name="updates" path="updates/" />'
fi
mkdir -p "$RES/xml"
cat > "$RES/xml/file_paths.xml" <<XML
<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
$UPDATE_PATH
    <cache-path name="progress-camera" path="progress-camera/" />
</paths>
XML

# --- No cloud or device-to-device backup: the WebView storage holds the session and health data ---
cat > "$RES/xml/data_extraction_rules.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
    <cloud-backup><exclude domain="root" /><exclude domain="file" /><exclude domain="database" /><exclude domain="sharedpref" /><exclude domain="external" /></cloud-backup>
    <device-transfer><exclude domain="root" /><exclude domain="file" /><exclude domain="database" /><exclude domain="sharedpref" /><exclude domain="external" /></device-transfer>
</data-extraction-rules>
XML
sed -i 's#android:allowBackup="true"#android:allowBackup="false" android:dataExtractionRules="@xml/data_extraction_rules"#' "$MANIFEST"
grep -q 'android:allowBackup="false"' "$MANIFEST" || { echo "ERROR: could not turn off backups in the manifest" >&2; exit 1; }

# --- Version numbers: versionCode goes up with every CI build ---
APP_VER="$(node -e "console.log(JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8')).version)" "$ROOT/Version")"
# Local builds use minutes since 2026 so `adb install -r` always works on test devices.
CODE="${GITHUB_RUN_NUMBER:-$(( ( $(date +%s) - 1767225600 ) / 60 ))}"
sed -i "s/versionCode [0-9]*/versionCode $CODE/; s/versionName \"[^\"]*\"/versionName \"$APP_VER\"/" android/app/build.gradle
grep -n "versionCode\|versionName" android/app/build.gradle

# Dependency checksums: Gradle refuses artifacts whose SHA-256 differs from the
# committed list, and the wrapper refuses a Gradle download with another checksum.
mkdir -p android/gradle
cp "$ROOT/tools/android/verification-metadata.xml" android/gradle/verification-metadata.xml
read -r DIST_NAME DIST_SHA < "$ROOT/tools/android/gradle-distribution.sha256"
WRAPPER=android/gradle/wrapper/gradle-wrapper.properties
grep -q "distributions/$DIST_NAME" "$WRAPPER" || { echo "ERROR: Gradle wrapper is not $DIST_NAME; update tools/android/gradle-distribution.sha256" >&2; exit 1; }
sed -i '/^distributionSha256Sum=/d' "$WRAPPER"
echo "distributionSha256Sum=$DIST_SHA" >> "$WRAPPER"

if [ "${SKIP_GRADLE:-0}" = "1" ]; then echo "SKIP_GRADLE set, stopping before the Android build"; exit 0; fi

cd android
chmod +x gradlew
if [ "$RELEASE" = 1 ]; then
  ./gradlew assembleRelease --no-daemon --console=plain
  cp app/build/outputs/apk/release/app-release-unsigned.apk "$OUT/rat-tracker-unsigned.apk"
  ls -la "$OUT/rat-tracker-unsigned.apk"
else
  if [ "${GRADLE_REVIEW_PUSH_DEPS:-0}" = "1" ]; then
    ./gradlew assembleDebug --no-daemon --console=plain --write-verification-metadata sha256
  else
    ./gradlew assembleDebug --no-daemon --console=plain
  fi
  cp app/build/outputs/apk/debug/app-debug.apk "$OUT/rat-tracker.apk"
  ls -la "$OUT/rat-tracker.apk"
fi

# Check the finished binary so permissions contributed by plugins are covered too.
if [ "$RELEASE" = 1 ]; then
  AAPT="$(find "${ANDROID_HOME:?}/build-tools" -type f -name aapt | sort -V | tail -1)"
  permissions="$("$AAPT" dump permissions "$OUT/rat-tracker-unsigned.apk")"
  if grep -Eq 'android.permission.(READ_MEDIA_IMAGES|READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE)' <<<"$permissions"; then
    echo "Unexpected broad media permission in merged APK" >&2
    exit 1
  fi
  # Only the GitHub build installs its own updates; a Play build must never ask for that.
  if [ "$DISTRIBUTION" = play ] && grep -q 'android.permission.REQUEST_INSTALL_PACKAGES' <<<"$permissions"; then
    echo "Unexpected installer permission in the Play build" >&2
    exit 1
  fi
fi
