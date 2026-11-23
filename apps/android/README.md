# Snagproof for Android

The field app: walk a unit, point at problems and say what's wrong. Items draft on the phone with Gemini Nano
through Firebase AI Logic hybrid inference, fall back to the cloud when the phone can't run the model, and queue
cloud checks until there's signal.

## Requirements

- JDK 17, Android SDK with platform 36 (`local.properties`: `sdk.dir=...`).
- A phone on Android 12+ (minSdk 31, for on-device speech recognition).
- On-device AI needs a Gemini Nano device, for example Pixel 9 / 10, Galaxy S25 / S26, Z Fold7 / Flip7, OnePlus 13 / 15.
  Other phones and emulators work too: the router sends AI tasks to the cloud and queues them when offline.

## Build

```sh
cd apps/android
./gradlew :app:assembleDebug          # app/build/outputs/apk/debug/app-debug.apk
./gradlew :app:assembleJudge          # app/build/outputs/apk/judge/app-judge.apk
./gradlew :app:testDebugUnitTest      # Smart Router tests
```

The `judge` build type is debuggable, signed with the debug key and uses the App Check debug provider.

The build downloads the MediaPipe hand landmark model (`hand_landmarker.task`, about 8 MB) into
`app/src/main/assets/` on first run; it is not committed. Without it the app still works, with pointing turned off.

## App Check

Release builds use Play Integrity. Debug and judge builds use the debug provider. Put a debug token that is
registered in the Firebase console (App Check → Apps → Manage debug tokens) in `local.properties`:

```
appcheck.debugToken=<uuid>
```

It is compiled into `BuildConfig` (never into tracked files) and seeded into the debug provider's storage before
App Check starts, so the installed APK uses that token. Without it, the debug provider prints a new token to logcat
(tag `DebugAppCheckProvider`); register that one instead.

## Firebase

`app/google-services.json` belongs to the `snagproof-hybrid` project. The app signs in anonymously (enable the
Anonymous provider in Firebase Auth) and creates a private demo project `projects/demo-{uid}` on first launch.
Remote Config defaults are bundled, matching `remoteconfig.template.json`.

## What's where

| Package | Contents |
|---|---|
| `app.snagproof.router` | Smart Router: the decision table that picks on-device, cloud, queue or rules for every task |
| `app.snagproof.ai` | Hybrid model wrapper, prompts (T1-T4), `@Generable` schemas, keyword rules |
| `app.snagproof.capture` | Frame ring buffer and sharpness scoring, hand tracking and the pointing detector, continuous speech recognition, the walk pipeline |
| `app.snagproof.work` | `CloudTaskWorker`: frame upload, cloud verify (T4) and cloud rewrite (T2) when there's signal |
| `app.snagproof.data` | Firestore access, model-call log, pending-task queue, Remote Config |
| `app.snagproof.ui` | Compose screens and components |

Settings has test switches (force cloud, force on-device, simulate offline) that feed the router, and Sun mode.
