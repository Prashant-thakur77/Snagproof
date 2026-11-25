# Snagproof

**Every snag, with proof.** Walk a unit with any camera glasses or a phone, point at each problem and say what's wrong. Snagproof writes the punch list **on the device as you speak**, even with zero bars in a basement or stairwell. When signal comes back, the cloud checks every item against its photo, flags anything that doesn't match, and gets each trade its own list.

- **Live app:** https://snagproof-hybrid.web.app (punch list at [`/app`](https://snagproof-hybrid.web.app/app), Capture on Chrome at [`/capture`](https://snagproof-hybrid.web.app/capture), AI check at [`/check`](https://snagproof-hybrid.web.app/check))
- **Android app:** [judge APK](https://github.com/Prashant-thakur77/Snagproof/releases/tag/v1.0.0) (also at [`/apk/snagproof-judge.apk`](https://snagproof-hybrid.web.app/apk/snagproof-judge.apk); source in [`apps/android`](apps/android))
- **Chrome extension:** [zip in the release](https://github.com/Prashant-thakur77/Snagproof/releases/tag/v1.0.0) (source in [`apps/extension`](apps/extension))
- **Demo video:** _link added at submission_

Built with **Firebase AI Logic hybrid inference**: Gemini Nano on Android and in Chrome, Gemini in the cloud, App Check, Auth, Firestore with offline persistence, Cloud Storage, Remote Config and Hosting.

## Why it matters

At the end of a job, a superintendent walks every unit and writes a punch list: the defects a trade must fix before the owner releases the final payment. Today that means a clipboard or phone notes, photos in the camera roll, and an evening of matching photos to notes and typing it up. Then the cycles start: "outlet in the hall" with no photo, trades marking items fixed that aren't, and owners finding them at move-in.

Two things make it hard to fix with an AI app:

- **No signal where the work is.** Basements, stairwells, steel-framed cores and new builds with no Wi-Fi. A cloud-only app stops exactly where the defects are.
- **Private sites.** Client names, unit numbers and disputes shouldn't be sent to a server just to draft a sentence.

Snagproof keeps the live, private, frequent work on the device and sends only the jobs that need a bigger model to the cloud.

## How the hybrid works

Every AI call goes through Firebase AI Logic. A **Smart Router** ([`apps/web/src/ai/router.ts`](apps/web/src/ai/router.ts), and the same table in Kotlin) picks the inference mode for each task from Remote Config, connectivity, battery, model status, prompt size and the kind of input. The app shows its choice on every item ("On device, 1.4 s", "Cloud", "Waiting for signal", "Rules") and explains why when you tap it. Each response's `inferenceSource` is logged to Firestore, because console monitoring doesn't show on-device calls.

| Task | Where it runs | Mode | Why |
|---|---|---|---|
| Speech to text | On-device recogniser (Android `SpeechRecognizer`, Chrome Web Speech `processLocally`) | n/a | Works with no signal; audio stays on the device |
| T1 Sort each sentence (defect, room, "it's fixed") | Gemini Nano | `PREFER_ON_DEVICE` | Runs every few seconds, live, offline |
| T2 Draft the item (title, trade, room, severity, action) | Gemini Nano with the clearest camera frame | `PREFER_ON_DEVICE` | The item appears seconds after it's said, with zero bars |
| T3 Photo pre-check | Gemini Nano with the frame | `ONLY_ON_DEVICE` | A free first opinion offline; it can only flag, never clear |
| T4 Verify item vs photo vs quote | Gemini in the cloud | `ONLY_IN_CLOUD` | The trust step needs the stronger vision model; queued until signal |
| T7/T8 Re-walk: is the defect still visible? | Gemini in the cloud | `ONLY_IN_CLOUD` | Several photos and the highest stakes (sign-off releases payment) |
| T9 Owner update | Gemini Nano on the PM's laptop | `PREFER_ON_DEVICE`, cloud when too long | Client names and disputes stay on the laptop |
| T10 Trade message | Gemini Nano | `PREFER_ON_DEVICE` | Short and private |
| T11 Find punch items in any page (extension) | Gemini Nano in Chrome | `PREFER_ON_DEVICE` | A PM's emails stay local |

**Router rules, in order:** kill switch → A/B switches (`router_force_cloud`, `router_force_on_device`) → input the on-device model can't take (audio, video, several photos) → too long for the on-device context → private site (keep on device) → on-device model busy (back off) → no signal (on device, or queue) → low battery (cloud) → the Remote Config default for the task.

**Turn on-device off and the product visibly breaks:** with no signal there are no items until reconnect, private-site mode can't run, and every call costs money. **Turn cloud off and trust degrades:** items stay "Checked on device" and nothing is signed off automatically.

## The numbers

Every number below comes from [`eval/score.py`](eval/score.py) over the run files in [`eval/results/`](eval/results). The same labelled sentences go through every mode; only the routing changes. Full report: [`eval/report.md`](eval/report.md).

<!-- eval:start -->
| Platform | Routing | Where the calls ran | Defects found | Trade right | Room right | Severity right | Re-walk "it's fixed" read right | T2 draft p50 | Cloud cost per run |
|---|---|---|---|---|---|---|---|---|---|
| web | hybrid | 0 on device, 47 cloud | 14/14 | 11/11 | 11/11 | 11/11 | 12/12 | 1915 ms | $0.0155 |
| web | cloud | 0 on device, 47 cloud | 14/14 | 10/11 | 11/11 | 10/11 | 12/12 | 2009 ms | $0.0155 |
| web | rules | 0 on device, 0 cloud, 45 rules | 14/14 | 11/11 | 11/11 | 9/11 | 12/12 | n/a | $0.0000 |

Text-only runs over 3 labelled walks (14 defects, 12 re-walk statements). Prompt-example items are left out of the field columns. The rules row is the no-AI fallback the router uses with no signal and no on-device model; its keyword map was written with these same walks in view, so it is in-sample and overstates how rules do on new walks (it also writes no description or action, just the inspector's words). Runs record whether Gemini Nano was available; a mode whose calls all show "cloud" ran where Nano wasn't available. Held-out walks and on-device runs are next.
<!-- eval:end -->

Reproduce:

```bash
pnpm -C apps/web dev                       # http://localhost:5173
APPCHECK_DEBUG_TOKEN=<token> CHROME_PATH=<chrome> node apps/web/scripts/run-eval.ts http://localhost:5173 hybrid cloud on_device rules
uv run python eval/score.py                # writes eval/report.md and eval/report.json
```

On-device numbers need a browser where Gemini Nano is available (Chrome 148+ on desktop that meets the hardware requirements), or the Android app on a supported phone. You can also open `/eval` in your own Chrome, run a mode and download the results file.

## Run it yourself

### Judges: App Check debug tokens

Firebase AI Logic requires App Check. The live site uses reCAPTCHA Enterprise, so it works in a normal browser with no setup. Debug tokens are only needed for the Chrome extension, the Android judge build, or a local dev server. They are listed in the Devpost testing instructions (they are not in this repo):

- **Web (local dev or any browser):** open `https://snagproof-hybrid.web.app/check?judge=<web token>` once. The token is kept in the browser's storage.
- **Android:** the judge APK is built with the Android judge token.
- **Chrome extension:** paste the web token when the side panel asks for it.

To register your own debug token for your own Firebase project: Firebase console → App Check → Apps → ⋮ → **Manage debug tokens** → Add.

### Web (Chrome)

```bash
pnpm -C apps/web install
pnpm -C apps/web dev          # http://localhost:5173 (use ?judge=<token> once for App Check)
pnpm -C apps/web test         # 134 tests
pnpm -C apps/web build && firebase deploy --only hosting
```

On-device AI in Chrome needs Chrome 148+ on desktop (Windows, macOS or Linux), 22 GB free disk, and a GPU with more than 4 GB of memory (or 16 GB RAM and 4 CPU cores). Click **Download the on-device model** on `/capture` or `/check` (Chrome only downloads it after a click). Without it, everything still works through the cloud, and the pills say so.

### Android

Open `apps/android` in Android Studio, or:

```bash
cd apps/android
echo "sdk.dir=$HOME/Android/Sdk" > local.properties
echo "appcheck.debugToken=<your registered debug token>" >> local.properties
./gradlew :app:assembleJudge      # app/build/outputs/apk/judge/app-judge.apk
./gradlew :app:testDebugUnitTest  # 42 tests: router, pointing, keyword rules
```

On-device inference uses `firebase-ai` 18.2.0 with `firebase-ai-ondevice` (Gemini Nano through AICore) on supported phones: Pixel 9, 10 and 11, Galaxy S25 and S26, and others. On other phones the same app runs through the cloud and queues work offline.

What the Android app does: CameraX capture with a 6-second frame ring and the sharpest frame picked per defect; continuous on-device speech recognition (or "Type instead"); MediaPipe hand tracking that pairs a held fingertip with the defect being described and marks it on the evidence photo; T1/T2/T3 through the hybrid model with `@Generable` structured output; every call logged with `inferenceSource`; a WorkManager queue that uploads the photo and runs the cloud check once per item when there's a connection; onboarding with the Gemini Nano status, download and warm-up; settings to force cloud, force on-device, simulate no signal, private site and Sun mode.

### Chrome extension

```bash
pnpm -C apps/extension install && pnpm -C apps/extension build
```

Then go to `chrome://extensions`, turn on Developer mode, click **Load unpacked** and choose `apps/extension/dist` (or unzip the release zip). Requires Chrome 138+. Select text on any page and choose **Find punch items with Snagproof**, or draft a trade message from the side panel. The extension asks once for the App Check debug token. Details: [`apps/extension/README.md`](apps/extension/README.md).

### Firebase project

`firebase.json` deploys Firestore and Storage rules, Firestore indexes, the Remote Config template and Hosting. The security rules ([`firestore.rules`](firestore.rules), [`storage.rules`](storage.rules)) give access per project member and role. Only a project manager signs off by hand, a re-walk can sign off only when the cloud confirmation says yes, clients can't write the audit log, and only project managers read project secrets. The rules are tested against the emulators (13 tests, Java 21 needed):

```bash
pnpm -C tests/rules install && pnpm -C tests/rules test
```

## What's in the repo

```
apps/web/        PM dashboard, Capture on Chrome, owner update, eval page, public site (React + Vite)
apps/android/    Field app (Kotlin, Jetpack Compose, CameraX, firebase-ai + firebase-ai-ondevice)
apps/extension/  Chrome extension (MV3 side panel)
eval/            Labels, transcripts, scorer and results
tests/rules/     Firestore and Storage security rules tests (emulators)
fixtures/        Sample project data (illustrations) and test media
packages/shared/ Design tokens shared by every app
.design/         Design system, taste and art direction
```

## Built during the hackathon

- The Firebase AI Logic hybrid inference stack on Android and Chrome: on-device Gemini Nano with Gemini in the cloud, and the Smart Router that picks the mode per task and explains it.
- The Android field app: live capture, on-device speech, on-device drafting with the camera frame, an offline queue, and cloud verification on reconnect.
- Capture on Chrome, the PM dashboard on Firestore, the owner update and trade messages, and the Chrome extension.
- New prompts and response schemas sized for on-device limits, and the rules fallback for when no model can run.
- The Firebase setup: App Check (Play Integrity, reCAPTCHA Enterprise, debug tokens), Auth, Firestore and Storage rules, Remote Config routing and kill switches, and Hosting.
- The routing eval: the same labelled items scored on device, in the cloud and hybrid.
- The design system and the public site.

## License

[Apache-2.0](LICENSE)
