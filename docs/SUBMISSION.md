# Snagproof: submission text

## Tagline

Every snag, with proof. A punch-list app that drafts on the device with zero bars and checks in the cloud when signal returns.

## Inspiration

At the end of every construction job, a superintendent walks each unit and writes the punch list: the defects a trade must fix before the owner releases the final payment. The walk happens in basements, stairwells and new builds with no Wi-Fi, so cloud-only tools stop exactly where the defects are. The write-up happens that evening, from notes and a camera roll. Then come the disputes: "outlet in the hall" with no photo, and trades marking items fixed that aren't.

## What it does

Built for AI wearables and hands-busy work: camera glasses, helmet and body cams, clip-on cameras, or just a phone. Point, talk, keep walking; Gemini Nano writes it up.

An inspector walks a unit with any camera glasses or a phone, points at each problem and says what's wrong.

- **On the device, as they speak:** speech is recognised locally, each sentence is sorted (defect, room, "it's fixed"), and Gemini Nano drafts the punch item (title, trade, room, severity, action) from the words and the clearest camera frame. It works with zero bars.
- **When signal returns:** queued cloud checks run exactly once per item. Gemini in the cloud verifies each item against its photo and the inspector's words, and flags anything that doesn't match for a human look.
- **For the project manager (Chrome):** a punch list on Firestore, an owner update and trade messages written by Gemini Nano on the laptop (client names stay local), and a Chrome extension that finds punch items in any email or page.
- **Pointing:** hand landmarks (MediaPipe, on Android and in Chrome through WebAssembly) find the fingertip held still while the inspector speaks, and mark that spot on the evidence photo the model sees.
- **Re-walk that catches false fixes:** say "the stove top is fixed". The device matches the claim to the open item, Gemini in the cloud compares the first-walk photo with the re-walk photo, and if the defect is still there the item goes back to "Needs a look": "Marked fixed on the re-walk, but the defect is still visible." A sign-off needs an independent second check; the security rules let an inspector close a re-walk item only when the closure records that check's "yes".
- **Live everywhere:** the dashboard updates in real time through Firestore listeners when a phone syncs, and shows a "New from the field" notice with the item; Remote Config changes (routing, kill switches, model names) reach open apps in real time; the owner update streams as Gemini writes it.
- **Trust:** every item shows where each AI step ran ("On device, 1.4 s", "Cloud", "Waiting for signal", "Rules") and why, plus a "How this walk was processed" log of every model call with its latency and cost.

## How we use Firebase AI Logic

Every AI call goes through Firebase AI Logic's hybrid inference:

- **Web:** `getGenerativeModel(ai, { mode, inCloudParams, onDeviceParams })` with JSON-schema `responseConstraint`, and `initializeDeviceModel()` behind a click.
- **Android:** `generativeModel(..., onDeviceConfig = OnDeviceConfig(mode = ...))` with `firebase-ai-ondevice`, `onDeviceExtension.checkStatus()/download()/warmUp()`, and `@Generable` structured output.

A **Smart Router** picks the `InferenceMode` per task from Remote Config, connectivity, battery, model status, prompt size and input type:

- live, private and frequent tasks prefer on-device
- photo verification and before/after comparison go to the cloud
- anything that needs the cloud while offline waits in a queue
- if no model can run, deterministic rules keep the walk going

We read `response.inferenceSource` on every call and log it to Firestore, because console monitoring doesn't show on-device calls.

## Engineering

- **Smart Router:** a pure, tested function (18 web tests, 38 Android tests) with a fixed rule order: kill switch, A/B switches, input the device can't take, token budget, private site, model busy, no signal, battery, Remote Config default.
- **Asymmetric trust:** the on-device check can only flag an item; only the cloud check clears it, and the security rules let an inspector close a re-walk item only when the closure records the cloud's "yes".
- **Offline queue:** each cloud task runs exactly once per item, and it stays queued if signal drops mid-call. Items drafted with rules while offline are re-drafted by the model on reconnect.
- **Security:** App Check with limited-use tokens on every AI call; Firestore and Storage rules per project and role, covered by 13 emulator tests (which caught and closed a real wildcard hole).
- **Tests:** 165 web, 62 Android and 13 rules tests. Architecture diagrams and the decision log are in the README and `docs/DECISIONS.md`.

## Firebase products

- **Firebase AI Logic** (hybrid: Gemini Nano and cloud Gemini).
- **App Check:** Play Integrity on Android, reCAPTCHA Enterprise on the web, debug tokens for judging.
- **Authentication.**
- **Cloud Firestore** with offline persistence, with security rules per project member and role.
- **Cloud Storage** for evidence photos.
- **Remote Config:** routing per task, cloud model names, A/B switches and kill switches.
- **Hosting.**

## Numbers

From `eval/score.py` on labelled walks; the same items in every routing mode (see the README table). Gemini in the cloud: 14 of 14 defects found, trade right 10 of 11, room right 11 of 11, severity right 10 of 11, re-walk "it's fixed" claims read right 12 of 12, median draft about 2 s, about $0.016 for the whole run. The rules fallback that keeps a walk going with no model is also scored, labelled in-sample.

## Built during the hackathon

- The Firebase AI Logic hybrid stack on Android and Chrome, with the Smart Router.
- The Android field app: capture, on-device speech and drafting, offline queue, cloud verification, and the re-walk check.
- An offline PWA, the Hybrid Console and a private-site switch.
- The walk-video sweep: import a recording from smart glasses, a helmet cam or a phone, and Gemini in the cloud proposes the defects the inspector walked past (cloud-only video input, deduped against the open list).
- Ask the punch list in plain language (typed or out loud), answered by the hybrid model grounded only in the project's items, and a project overview with a handover-readiness meter and charts by trade, room and severity.
- A reply drafter in the Chrome extension: select a GC or owner email and Gemini Nano drafts the PM's reply in Chrome, without promising a payment or sign-off the facts don't support.
- Capture on Chrome, the PM dashboard on Firestore, the owner update and trade messages, and the Chrome extension.
- New prompts and schemas sized for on-device limits, and the rules fallback.
- The full Firebase setup: App Check, Auth, rules, Remote Config and Hosting.
- The routing eval, the design system and the public site.

## Challenges

- On-device limits shaped every prompt: about 4,000 tokens and one image on Android, and outputs kept short. Each prompt is budgeted, and the router sends anything too long to the cloud with a visible reason.
- Hybrid needs honesty in the UI. If a device can't run Gemini Nano, the pill says "Cloud" and why.

## What's next

- iOS with Apple Foundation Models.
- Imported walk videos already work on the web: the walk-video sweep (`/sweep`) scans a recording from smart glasses, a helmet cam or a phone and proposes the defects that were missed. Live glasses streams through the same capture-source adapter are next.
- Trade dispatch over Slack and email through Cloud Functions.

## Testing instructions (for the private "testing" field)

- **Live app:** https://snagproof-hybrid.web.app/app (also on https://snagproof.prashantthakur.dev). Capture on Chrome: `/capture`. Project overview with charts: `/overview`. Hybrid Console (every task's routing, live, with switches): `/console`. Walk-video sweep (import a walk; the cloud finds missed defects): `/sweep`. Ask the punch list in plain language: `/ask`. AI check: `/check`.
- App Check on the live site uses reCAPTCHA Enterprise, so no token is needed there.
- **Debug tokens** (judging only, revoked after judging):
  - Web: `<web-judge token>`. Use it as `https://snagproof-hybrid.web.app/check?judge=<token>` for a local dev server.
  - Android judge APK: built in.
  - Chrome extension: paste the web token when the side panel asks.
- **Android:** https://snagproof-hybrid.web.app/apk/snagproof-judge.apk. On-device needs a Gemini Nano phone (Pixel 9/10/11, Galaxy S25/S26); other phones use the cloud.
