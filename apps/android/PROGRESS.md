# Android progress

## 2026-11-30 20:22 IST — first green build

- Judge APK: `apps/android/app/build/outputs/apk/judge/app-judge.apk` (built 20:21 IST, ~88 MB, unminified).
- Debug APK: `apps/android/app/build/outputs/apk/debug/app-debug.apk`.
- Build: `cd apps/android && ./gradlew :app:assembleDebug :app:assembleJudge`; tests: `./gradlew :app:testDebugUnitTest` (29 router tests pass).
- Toolchain: Gradle 8.14.3 wrapper, AGP 8.12.2, Kotlin 2.4.21 (firebase-auth 25 / genai-schema ship Kotlin 2.4 metadata), KSP 2.3.14.
- AI backend: `GenerativeBackend.agentPlatform("global")` (the 18.2.0 name for the Vertex backend), limited-use App Check tokens.
- Structured output: `@Serializable @Generable` + KSP `firebaseAISchema()` + `generateObject` works; text-JSON fallback if decoding fails.
- App Check: judge/debug builds seed the debug provider's SharedPreferences secret with `appcheck.debugToken` from local.properties.

Working in this build: onboarding + model status card, anonymous sign-in + demo project, Smart Router, capture screen
(CameraX + frame ring + sharpest frame, continuous speech, type-instead), T1/T2/T3 hybrid pipeline with rules fallback,
items + modelCalls in Firestore, WorkManager cloud queue (T2 rewrite, T4 verify with Storage upload first), punch list,
item detail with "How we know", processing screen, settings toggles.

Next: design tokens + fonts + logo, smoke test, size trim.

## 2026-11-30 20:25 IST — design tokens applied

- Judge APK rebuilt 20:25 IST: `apps/android/app/build/outputs/apk/judge/app-judge.apk` (~89 MB, unminified).
- Theme now uses `packages/shared/design/tokens.json`: primer/sheet/graphite/pencil, tape fill + tape ink, redline for
  defects only, hi-vis orange "Needs a look", lime/blue/concrete(dashed)/kraft pills, Sun mode toggle in Settings.
- Fonts bundled in `res/font`: Archivo (variable, wdth 125 for titles), Martian Mono (pills/readouts), Permanent Marker (tape tab numerals).
- Launcher icon: adaptive icon from `.design/logo/snagproof-mark.svg` on primer.
- No emulator image is installed (sdkmanager install was blocked), so there's no runtime smoke test yet.

Next: hand-pointing dot (MediaPipe) on evidence frames, keyword-rule tests.

## 2026-11-30 20:30 IST — pointing, tests, judge APK refreshed

- Judge APK rebuilt 20:30 IST: `apps/android/app/build/outputs/apk/judge/app-judge.apk` (~126 MB; arm64-v8a + x86_64 only, unminified).
- Hand pointing: MediaPipe Hand Landmarker (tasks-vision 1.2.3, model downloaded into assets at build time) on every
  buffered frame; PointDetector (hold ≥ 0.4 s, ≥ 3 frames, still fingertip) pairs a hold with each defect mention;
  the evidence frame is the sharpest frame inside the hold, with a tape-ink ring drawn at the fingertip
  (`evidence.pointer {x,y}`, `grounding: "pointed_only"`). Live fingertip dot over the camera preview.
  Raw `frame.jpg` is what gets uploaded; the dotted copy is what the models see.
- Tests: 42 JVM unit tests pass (29 router, 7 pointing, 6 keyword rules). Lint: 0 errors.
- Cloud tasks that keep failing (8 attempts) now write `cloud_tasks.{task}.failed_at/error` on the item.
- Speech: if the on-device English pack is missing, the app requests it (API 33+) and continues with the regular recogniser.

## 2026-11-30 20:31 IST — handoff state

- Judge APK 20:31 IST: `apps/android/app/build/outputs/apk/judge/app-judge.apk` (~127 MB). Debug APK alongside.
- Done on a walk now opens "How this walk was processed". Onboarding shows whether speech runs on the phone.
- Not verified at runtime: no device or emulator image here. First run on a real phone should check: anonymous
  sign-in, App Check debug token accepted, the hybrid T1/T2 calls (Agent Platform backend), T4 upload + verify.
- Open: `gradle.properties` sets `-Djava.io.tmpdir=/home/prashant/.cache/cc-tmp` as asked; that path doesn't exist on
  other machines and will break their builds. Remove it (or move it to ~/.gradle/gradle.properties) before publishing.
- Size: unminified because R8 can't be tested here; turning on minify for `judge` should cut it below 30 MB.

## 2026-11-30 23:01 IST — re-walk: catch a false "fixed"

- Judge APK rebuilt 23:01 IST: `apps/android/app/build/outputs/apk/judge/app-judge.apk` (~132 MB, unminified).
- Tests: 62 JVM unit tests pass (38 router, 11 re-walk, 7 pointing, 6 keyword rules).
- Capture has a 64 dp "First walk" / "Re-walk: check fixes" switch. Re-walk mode loads the project's open items
  (status != closed, not dismissed) with `evidence.frame_url`, and uses the local first-walk frame when it is still on
  the phone. Walks are written with `kind: "rewalk"`; switching kind mid-walk closes the current walk.
- A status sentence (T1 `status_update` or `claimed` set) goes to T6 (router default PREFER_ON_DEVICE, text only,
  `@Generable StatusMatch`), with the web's keyword-overlap matcher as the no-model fallback. Matches below Remote
  Config `rewalk_match_min_conf` (0.5) are dropped.
- "Fixed" claims queue a `T7` PendingTask (WorkManager key `T7-{item}-{rewalk}`; the after frame is saved to
  `files/rewalk/`). CloudTaskWorker downloads the before photo (local file first, else `frame_url`), runs T7 with both
  photos ONLY_IN_CLOUD on `model_cloud_compare`, falling back to `model_cloud_vision` and then gemini-3.5-flash-lite on
  error, runs T8 when T7 says "no", then `Rewalk.decideClosure` (ported, same table as the web) writes `status`,
  `review_reason` and `closure {rewalk_id, quote, voice_status, vision_status, decision, note, confirm, decided_at}`.
  "Not fixed" / "unclear" claims are closed out on the phone with no photo check. Every T6/T7/T8 call is logged
  to modelCalls.
- Re-walk checks list on Capture: tape tab, title, quote, "Said: Fixed", before/after thumbnails, T6/T7/T8 pills
  (offline T7 shows "Waiting for signal"), decision line. A caught false fix strikes through "Fixed", shows the
  REVIEW_FALSE_FIX sentence in redline text with a redline border, and TalkBack says "Item N: marked fixed but still
  visible".
- Not verified at runtime (no device). Worker progress reaches the screen through an in-process `RecheckBus`; after
  a process restart the result is only in Firestore (the punch list), not on the Capture card.
