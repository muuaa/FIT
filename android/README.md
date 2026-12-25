# Better for Android (APK)

A wrapper around https://muuaa.github.io/FIT/ (a Bubblewrap project with its own launcher, widgets and notifications).
The app inside updates automatically with the website; rebuild only to change the icon, name or splash.

- `twa-manifest.json`: wrapper settings (package `io.github.muuaa.bettertogether`).
- `assetlinks.json`: must be served at `https://muuaa.github.io/.well-known/assetlinks.json`
  (repo `muuaa/muuaa.github.io`) so Android trusts the app: no address bar, and
  notifications come from the app.
- The signing key is **not** in this repo. Keep `better.keystore` and its password private; future
  APKs must be signed with the same key to install as updates. (From 1.36 the app is signed with a
  new key, fingerprint `FE:16:55:…:48:1F`: the earlier key was lost, so 1.35 → 1.36 was a one-time
  uninstall + install, which the update banner walks through via `reinstallBelow` in app-version.json.)

## Building

`./build-apk.sh <versionCode> <versionName>` does everything: a fresh Bubblewrap project from
`twa-manifest.json`, `native/` copied over it (code, manifest, widgets, the launch animation, the
full-bleed icon images), Firebase messaging and BuildConfig turned on, then a signed `out/Better.apk`.
It needs, outside the repo, the keystore + password file and `firebase.xml` (the Firebase Android
app's `google_app_id`, `google_api_key`, `gcm_defaultSenderId`, `project_id`,
`google_storage_bucket` as string resources); see the top of the script.
Release: copy `out/Better.apk` to `muuaa.github.io` (also as `BetterTogether.apk` for old links),
bump `app-version.json`, and add a What's new entry with `apk: { code, version }`.

## Native notifications (Firebase)

`native/` holds the Java files that replace the Bubblewrap-generated ones. They show notifications
as the app's own (no website link). Firebase is configured by the `firebase.xml` string resources
(no google-services plugin needed). The server sends through Firebase when the
`FCM_SERVICE_ACCOUNT` secret is set.

From build 38 (1.37) the page can take shown notifications away: `BTNative.clearNotifications(tags)`,
called when what they were about is done in the app (`src/features/reminders/today.tsx`). Older builds
keep them until they're swiped away or opened.

## Full screen

From build 40 (1.39) the page is drawn behind the phone's status and navigation bars. The page asks for it
(`BTNative.fullScreen()`, called in `index.html`) and gets back what the bars cover, kept in `--safe-top` and
`--safe-bottom`; `window.__btInsets(top, bottom)` is called when that changes. In CSS use those two, not
`env(safe-area-inset-*)`. An older copy of the website never asks, so it stays clear of the bars. Android 11+.
The window needs `FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS`: build 39 lacked it, so Android painted both bars black over the page.
