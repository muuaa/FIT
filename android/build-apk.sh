#!/usr/bin/env bash
# Builds and signs Better.apk from this folder. Nothing secret is in the repo; it needs, outside it:
#   KEYSTORE  (default /root/keys/better.keystore, alias "better") and its password file KEYPASS
#   FIREBASE  a res/values XML with google_app_id, google_api_key, gcm_defaultSenderId, project_id,
#             google_storage_bucket (the Firebase Android app's values; default /root/keys/firebase.xml)
#   ANDROID_HOME with platforms;android-36 and build-tools;35.0.0
# Usage: android/build-apk.sh <versionCode> <versionName>   → writes android/out/Better.apk
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
CODE="$1"; NAME="$2"
KEYSTORE="${KEYSTORE:-/root/keys/better.keystore}"; KEYPASS="${KEYPASS:-/root/keys/better.pass}"
FIREBASE="${FIREBASE:-/root/keys/firebase.xml}"; ANDROID_HOME="${ANDROID_HOME:-/root/android-sdk}"
WORK="${WORK:-/root/apkbuild}"; BW="${BW:-/root/bw}"
for f in "$KEYSTORE" "$KEYPASS" "$FIREBASE"; do [ -f "$f" ] || { echo "missing $f" >&2; exit 1; }; done

# 1. A fresh Bubblewrap project from twa-manifest.json.
mkdir -p "$BW"; [ -d "$BW/node_modules/@bubblewrap/core" ] || (cd "$BW" && npm init -y >/dev/null && npm i -s @bubblewrap/core@1.24.1)
rm -rf "$WORK"
NODE_PATH="$BW/node_modules" node -e '
const {TwaGenerator, TwaManifest, ConsoleLog} = require("@bubblewrap/core");
const j = require(process.argv[1]); j.appVersionCode = +process.argv[3]; j.appVersionName = process.argv[4];
new TwaGenerator().createTwaProject(process.argv[2], new TwaManifest(j), new ConsoleLog("gen")).catch(e => { console.error(e); process.exit(1); });
' "$HERE/twa-manifest.json" "$WORK" "$CODE" "$NAME"

# 2. Our native code and resources over the generated ones (incl. the full-bleed icon images).
M="$WORK/app/src/main"; N="$HERE/native"
cp "$N"/*.java "$M/java/io/github/muuaa/bettertogether/"
cp "$N/AndroidManifest.xml" "$M/"
for d in anim drawable layout values xml mipmap-hdpi mipmap-mdpi mipmap-xhdpi mipmap-xxhdpi mipmap-xxxhdpi drawable-hdpi drawable-mdpi drawable-xhdpi drawable-xxhdpi drawable-xxxhdpi; do mkdir -p "$M/res/$d"; cp -r "$N/res/$d/." "$M/res/$d/"; done
cp "$N/res/splash_anim.xml" "$N/res/splash_icon.xml" "$N/res/blank_icon.xml" "$M/res/drawable/"
cp "$N/res/styles.xml" "$M/res/values/styles.xml"
mkdir -p "$M/res/values-v31"; cp "$N/res/styles-v31.xml" "$M/res/values-v31/styles.xml"
cp "$N/ic_launcher.xml" "$M/res/mipmap-anydpi-v26/ic_launcher.xml"
cp "$FIREBASE" "$M/res/values/firebase.xml"

# 3. Gradle: BuildConfig, Firebase messaging, the version name, mavenCentral.
G="$WORK/app/build.gradle"
sed -i "s/versionName \"[^\"]*\"/versionName \"$NAME\"/" "$G"
sed -i 's/^    compileOptions {/    buildFeatures {\n        buildConfig true\n    }\n    compileOptions {/' "$G"
sed -i "s#\(implementation 'com.google.androidbrowserhelper:androidbrowserhelper:[^']*'\)#\1\n    implementation 'com.google.firebase:firebase-messaging:24.1.0'#" "$G"
sed -i 's/jcenter()/mavenCentral()/' "$WORK/build.gradle"
echo "sdk.dir=$ANDROID_HOME" > "$WORK/local.properties"
(cd "$WORK" && ANDROID_HOME="$ANDROID_HOME" ./gradlew --no-daemon -q assembleRelease)

# 4. Align and sign.
BT="$ANDROID_HOME/build-tools/35.0.0"; OUT="$HERE/out"; mkdir -p "$OUT"
"$BT/zipalign" -f -p 4 "$WORK/app/build/outputs/apk/release/app-release-unsigned.apk" "$OUT/aligned.apk"
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-key-alias better --ks-pass "file:$KEYPASS" --out "$OUT/Better.apk" "$OUT/aligned.apk"
rm -f "$OUT/aligned.apk" "$OUT/Better.apk.idsig"
"$BT/apksigner" verify --print-certs "$OUT/Better.apk" | grep SHA-256
