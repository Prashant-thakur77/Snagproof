# Snagproof

**Every snag, with proof.** Walk a unit with any camera glasses or a phone, point at each problem and say what's wrong. Snagproof writes the punch list **on the device as you speak**, even with zero bars in a basement or stairwell. When signal comes back, the cloud checks every item against its photo, flags anything that doesn't match, and gets each trade its own list.

- **Live app:** https://snagproof-hybrid.web.app (also on [snagproof.prashantthakur.dev](https://snagproof.prashantthakur.dev)) — punch list at [`/app`](https://snagproof-hybrid.web.app/app), Capture on Chrome at [`/capture`](https://snagproof-hybrid.web.app/capture), the project overview at [`/overview`](https://snagproof-hybrid.web.app/overview), the Hybrid Console at [`/console`](https://snagproof-hybrid.web.app/console), the walk-video sweep at [`/sweep`](https://snagproof-hybrid.web.app/sweep), Ask the punch list at [`/ask`](https://snagproof-hybrid.web.app/ask), AI check at [`/check`](https://snagproof-hybrid.web.app/check)
- **Android app:** [judge APK](https://github.com/Prashant-thakur77/Snagproof/releases/tag/v1.0.0) (also at [`/apk/snagproof-judge.apk`](https://snagproof-hybrid.web.app/apk/snagproof-judge.apk); source in [`apps/android`](apps/android))
- **Chrome extension:** [zip in the release](https://github.com/Prashant-thakur77/Snagproof/releases/tag/v1.0.0) (source in [`apps/extension`](apps/extension))
- **Demo video:** https://youtu.be/7beHFGviivU

Built with **Firebase AI Logic hybrid inference** (Gemini Nano on Android and in Chrome, Gemini in the cloud), plus App Check, Authentication, Firestore with offline persistence and real-time sync, Cloud Storage, Cloud Functions, Remote Config with real-time updates, and Hosting.

## At a glance

![Snagproof: punch lists with zero bars. Gemini Nano drafts on the device, Gemini checks in the cloud.](apps/web/public/press/01-hero.png)

| | |
|---|---|
| **Problem** | Construction punch walks happen where there's no signal; the write-up happens that evening; false "fixed" claims cost money at handover. |
| **Hybrid AI** | 14 AI tasks, each routed per call by a tested Smart Router between **Gemini Nano on the device** and **Gemini in the cloud** through Firebase AI Logic, with a rules fallback so a walk never stops. |
| **Surfaces** | Web app on Chrome (one-tap install, works offline), Android field app (Kotlin, Jetpack Compose, CameraX), Chrome extension (side panel), public site with a scroll-driven 3D tour. |
| **For the inspector** | Point, talk, keep walking: on-device speech, fingertip pointing, items drafted in seconds with zero bars, a re-walk that catches false fixes. |
| **For the project manager** | Live punch list, project overview with a handover-readiness meter and clickable charts, Ask the punch list (typed or out loud), walk-video sweep with one-tap Add all, owner update you can email or share, trade messages, replies to GCs and owners from the Chrome extension, trade-grouped print report, CSV export, a Ctrl/⌘ K palette to jump anywhere, and a live notice the moment an item syncs in from the field. |
| **Trust** | Every item shows where each AI step ran and why. The device can flag; only the cloud clears. Security rules enforce it. |
| **Firebase** | AI Logic (hybrid), App Check (limited-use tokens), Authentication, Firestore (offline + real time), Cloud Storage, Remote Config (live routing and kill switches), Cloud Functions, Hosting. |
| **Tests** | 165 web, 62 Android, 13 security-rules and 13 Cloud Functions tests, plus a routing eval on labelled walks. |

<p>
  <img src="apps/web/public/press/04-rewalk-catch.png" alt="The re-walk catch: first-walk and re-walk photos, the defect is still visible" width="49%">
  <img src="apps/web/public/press/02-overview.png" alt="Project overview with charts by trade, room and severity" width="49%">
</p>
<p>
  <img src="apps/web/public/press/06-video-sweep.png" alt="Walk-video sweep: the cloud finds the defects that were walked past" width="49%">
  <img src="apps/web/public/press/05-ask.png" alt="Ask the punch list, answered by the hybrid model" width="49%">
</p>

## Why it matters

At the end of a job, a superintendent walks every unit and writes a punch list: the defects a trade must fix before the owner releases the final payment. Today that means a clipboard or phone notes, photos in the camera roll, and an evening of matching photos to notes and typing it up. Then the cycles start: "outlet in the hall" with no photo, trades marking items fixed that aren't, and owners finding them at move-in.

Two things make it hard to fix with an AI app:

- **No signal where the work is.** Basements, stairwells, steel-framed cores and new builds with no Wi-Fi. A cloud-only app stops exactly where the defects are.
- **Private sites.** Client names, unit numbers and disputes shouldn't be sent to a server just to draft a sentence.

Snagproof keeps the live, private, frequent work on the device and sends only the jobs that need a bigger model to the cloud.

## Built for AI wearables

Inspection work happens with your hands full. Snagproof is built for **AI wearables**: point at the problem, say what's wrong, and Gemini Nano writes the punch item while you keep walking.

| Device | How it works with Snagproof today |
|---|---|
| **Phone** (Android, or Chrome on a laptop or tablet) | Live capture: camera, on-device speech, fingertip pointing, on-device drafting |
| **Camera glasses** | Record the walk on the glasses, then drop the clip into the [walk-video sweep](https://snagproof-hybrid.web.app/sweep): Gemini in the cloud scans it and proposes the defects you walked past, each with the moment it appears |
| **Helmet cams, body cams, clip-on cameras** | Same as glasses: any device that saves a video file feeds the walk-video sweep |
| **Voice-only AI pendants and earbuds** | The spoken notes become items; the photo comes from the phone |
| **Live wearable streams** (next) | Glasses SDKs that stream frames and audio plug into the same capture adapter (`CaptureSource`), so the rest of the app doesn't change |

The same walk-and-say pattern fits other jobs with checklists and no signal: home inspections, property handovers, insurance claims, facilities rounds in plant rooms, hotel turnovers, rental move-in and move-out reports, and factory quality checks.

## How the hybrid works

Every AI call goes through Firebase AI Logic. A **Smart Router** ([`apps/web/src/ai/router.ts`](apps/web/src/ai/router.ts), and the same table in Kotlin) picks the inference mode for each task from Remote Config, connectivity, battery, model status, prompt size and the kind of input. The app shows its choice on every item ("On device", "Cloud", "Waiting for signal", "Rules", with the measured latency) and explains why when you tap it. Each response's `inferenceSource` is logged to Firestore, because console monitoring doesn't show on-device calls.

| Task | Where it runs | Mode | Why |
|---|---|---|---|
| Speech to text | On-device recogniser (Android `SpeechRecognizer`, Chrome Web Speech `processLocally`) | n/a | Works with no signal; audio stays on the device |
| T1 Sort each sentence (defect, room, "it's fixed") | Gemini Nano | `PREFER_ON_DEVICE` | Runs every few seconds, live, offline |
| T2 Draft the item (title, trade, room, severity, action) | Gemini Nano with the clearest camera frame | `PREFER_ON_DEVICE` | The item appears seconds after it's said, with zero bars |
| T3 Photo pre-check | Gemini Nano with the frame | `ONLY_ON_DEVICE` | A free first opinion offline; it can only flag, never clear |
| T4 Verify item vs photo vs quote | Gemini in the cloud | `ONLY_IN_CLOUD` | The trust step needs the stronger vision model; queued until signal |
| T6 Re-walk: which open item is this "it's fixed" about? | Gemini Nano | `PREFER_ON_DEVICE` | Matches words to the project's open items while walking, privately |
| T7 Re-walk: is the defect still visible? T8: independent second look before any sign-off | Gemini in the cloud (`gemini-4-hydrogen`, falling back to 3.8 Flash) | `ONLY_IN_CLOUD` | Two photos (first walk and re-walk) and the highest stakes: sign-off releases payment |
| T9 Owner update | Gemini Nano on the PM's laptop | `PREFER_ON_DEVICE`, cloud when too long | Client names and disputes stay on the laptop |
| T10 Trade message | Gemini Nano | `PREFER_ON_DEVICE` | Short and private |
| T11 Find punch items in any page (extension) | Gemini Nano in Chrome | `PREFER_ON_DEVICE` | A PM's emails stay local |
| T12 Walk-video sweep: find missed defects in an imported walk | Gemini in the cloud | `ONLY_IN_CLOUD` | Video-scale input never runs on-device; proposes items the live walk missed |
| T13 Ask the punch list in plain language | Gemini Nano | `PREFER_ON_DEVICE` | Short and private; grounded in the project's own items |
| T14 Draft a reply to a GC, owner or trade message (extension) | Gemini Nano in Chrome | `PREFER_ON_DEVICE` | The message stays in Chrome; never promises a payment or sign-off the facts don't support |

**Router rules, in order:** kill switch → A/B switches (`router_force_cloud`, `router_force_on_device`) → input the on-device model can't take (audio, video, several photos) → too long for the on-device context → private site (keep on device) → on-device model busy (back off) → no signal (on device, or queue) → low battery (cloud) → the Remote Config default for the task.

**The re-walk catch, live.** In Capture's re-walk mode, the inspector says "the stove top damage is fixed". T6 matches that to open item #1. T7 compares the first-walk photo with the current frame in the cloud. Because the burn mark is still there, the item goes to Needs a look: ~~Fixed~~ *"Marked fixed on the re-walk, but the defect is still visible."* If T7 sees it fixed, T8 must independently say "yes" before the item is signed off. The Firestore rules let an inspector close a re-walk item only when its closure records that "yes" (`closure.confirm.shows_fixed == 'yes'`); a plain-fix close by an inspector is rejected, and only a PM can override. The decision table is `decideClosure` in [`apps/web/src/ai/prompts.ts`](apps/web/src/ai/prompts.ts), with 6 tests.

**Turn on-device off and the product visibly breaks:** with no signal there are no items until reconnect, private-site mode can't run, and every call costs money. **Turn cloud off and trust degrades:** items stay "Checked on device" and nothing is signed off automatically.

## Designing around Gemini Nano's limits

Gemini Nano is a small model that runs on the device, and the platforms set real limits on it. Snagproof was built around each one, so the product stays fast, private and dependable on every device.

| On-device limit (platform) | What Snagproof does about it |
|---|---|
| **Context window:** about 4,000 tokens on Android (AICore) and about 9,200 in Chrome | Every prompt has a per-platform budget (3,600 on Android, 8,500 in Chrome). The router sends anything longer to the cloud with a visible reason, and the extension splits long pages into on-device chunks. |
| **One image per call** on Android | The capture pipeline picks the single sharpest frame per defect. Two-photo work (before/after on a re-walk) goes to the cloud vision model. |
| **No audio or video input** to the on-device model | Speech runs on the device's own recogniser (Android `SpeechRecognizer`, Chrome Web Speech `processLocally`). Whole-walk video goes to the cloud sweep. |
| **Hardware availability:** AICore ships Gemini Nano on recent flagship phones (Pixel 9 and later, Galaxy S25 and later); Chrome needs supported hardware and a one-time model download | Onboarding shows the model's status with a one-tap download and warm-up. On any other device the same calls run in the cloud, and the pill says so. |
| **Quota and busy states:** the on-device model can be busy or briefly unavailable | The router backs off ("model busy") and retries, or uses the cloud, without dropping the task. |
| **Short outputs work best** | Every task has a tight JSON schema (`responseConstraint` on web, `@Generable` on Android), so outputs stay around 60 to 220 tokens and always parse. |

The result: the live, frequent and private work (sorting sentences, drafting items, matching "it's fixed" claims, owner updates, trade messages and replies) stays on the device, and only the jobs that need a bigger model or more than one photo go to the cloud.

## Architecture

```mermaid
flowchart LR
  subgraph Field["Field (no signal is normal)"]
    A1["Android app<br/>Kotlin, Compose, CameraX"]
    W1["Capture on Chrome<br/>React, getUserMedia"]
  end
  subgraph Desk["Desk"]
    W2["PM dashboard<br/>React, TanStack Query"]
    X1["Chrome extension<br/>MV3 side panel"]
  end
  subgraph Device["On the device"]
    STT["On-device speech<br/>SpeechRecognizer, Web Speech processLocally"]
    HAND["MediaPipe hand landmarks<br/>(Android, Chrome)"]
    NANO["Gemini Nano<br/>AICore on Android, built-in AI in Chrome"]
    R["Smart Router<br/>pure function, Remote Config driven"]
    Q["Offline queue<br/>WorkManager, in-memory drain"]
    CACHE["Firestore offline cache<br/>persistentLocalCache"]
  end
  subgraph Firebase["Firebase (project snagproof-hybrid, Blaze)"]
    AC["App Check<br/>reCAPTCHA Enterprise, Play Integrity, debug"]
    AIL["Firebase AI Logic<br/>hybrid inference"]
    GEM["Gemini in the cloud<br/>3.5 Flash-Lite, 3.8 Flash"]
    FS[("Cloud Firestore<br/>rules, 13 tests")]
    ST[("Cloud Storage<br/>evidence photos")]
    RC["Remote Config<br/>routes, kill switches, models"]
    AU["Authentication<br/>anonymous, Google, email"]
    FN["Cloud Functions<br/>audit log, walk stats, dispatch"]
    HO["Hosting<br/>web app, site, APK"]
  end
  A1 & W1 --> STT --> R
  A1 & W1 --> HAND
  R -->|"ON_DEVICE"| NANO
  R -->|"IN_CLOUD"| AIL
  NANO -. "same SDK call" .- AIL
  AIL --> AC
  AIL --> GEM
  A1 & W1 & W2 & X1 --> CACHE --> FS
  Q -->|"on reconnect"| AIL
  Q --> ST
  RC --> R
  FS --> FN
  W2 & X1 --> R
  AU --> FS
```

Every AI call, on the device or in the cloud, is the **same Firebase AI Logic call**. On web it's `getGenerativeModel(ai, { mode, inCloudParams, onDeviceParams })`; on Android it's `generativeModel(..., onDeviceConfig = OnDeviceConfig(mode))`. The SDK runs it on Gemini Nano when the router asks for on-device and the model is ready, and in the cloud otherwise. The response's `inferenceSource` says which one ran.

## A walk, end to end

```mermaid
sequenceDiagram
  autonumber
  actor I as Inspector
  participant S as On-device speech
  participant R as Smart Router
  participant N as Gemini Nano
  participant C as Firestore (offline cache)
  participant Q as Cloud queue
  participant G as Gemini (cloud, via AI Logic)
  participant St as Cloud Storage
  participant F as Cloud Functions
  I->>S: "Hallway, the outlet cover is cracked"
  S->>R: sentence + time span
  R->>N: T1 sort it (no signal: ONLY_ON_DEVICE)
  N-->>R: defect, room Hallway
  Note over R: sharpest camera frame from the last 1.5 s (Laplacian variance)
  R->>N: T2 draft item (words + one JPEG)
  N-->>C: title, trade, room, severity, action + inferenceSource
  R->>N: T3 photo pre-check (can only flag)
  C-->>Q: cloud check queued ("Waiting for signal")
  Note over I,Q: signal returns
  Q->>G: T4 verify item vs photo vs quote (ONLY_IN_CLOUD)
  G-->>C: consistent / "The frame doesn't show the defect described."
  Q->>St: upload frame.jpg
  C->>F: item written
  F->>C: audit entry + project counts
```

## The Smart Router

```mermaid
flowchart TD
  S([task to run]) --> K{"Remote Config<br/>kill_Tn?"}
  K -- yes --> SKIP[skip: Turned off by your admin]
  K -- no --> AB{"router_force_cloud /<br/>router_force_on_device?"}
  AB -- cloud --> CL1{offline?}
  CL1 -- yes --> Q1[queue]
  CL1 -- no --> CLOUD1[ONLY_IN_CLOUD]
  AB -- device --> D1{model ready?}
  D1 -- yes --> DEV1[ONLY_ON_DEVICE]
  D1 -- no --> RULES1[rules or skip]
  AB -- neither --> IN{"needs audio, video,<br/>2+ photos, or a cloud-only task?"}
  IN -- yes --> CL2{offline?}
  CL2 -- yes --> Q2["queue: Needs the cloud. Waiting for signal"]
  CL2 -- no --> CLOUD2[ONLY_IN_CLOUD]
  IN -- no --> TOK{"estimated tokens ><br/>platform budget?"}
  TOK -- yes --> CH{offline?}
  CH -- yes --> CHUNK[split into on-device parts, or queue]
  CH -- no --> PIC[PREFER_IN_CLOUD: Too long for on-device]
  TOK -- no --> PRIV{private site?}
  PRIV -- yes --> PD{model ready?}
  PD -- yes --> DEV2[ONLY_ON_DEVICE: kept on this device]
  PD -- no --> RQ[rules or queue]
  PRIV -- no --> BUSY{"model busy<br/>and backing off?"}
  BUSY -- yes --> PIC2[PREFER_IN_CLOUD or queue]
  BUSY -- no --> OFF{offline?}
  OFF -- yes --> OD{model ready?}
  OD -- yes --> DEV3[ONLY_ON_DEVICE: No signal]
  OD -- no --> RULES2[rules or queue]
  OFF -- no --> BAT{"battery below floor<br/>or power saver?"}
  BAT -- yes --> PIC3[PREFER_IN_CLOUD: Saving battery]
  BAT -- no --> DEF["Remote Config route_Tn<br/>(skip if ONLY_ON_DEVICE and no model)"]
```

Each leaf returns `{ action, mode, reason, explain }`. `explain` is the sentence on the item's pill. Token budgets per platform sit under the documented on-device limits: Android 3,600 of 4,000, iOS 3,700 of 4,096, Chrome 8,500 of 9,216. The estimate is characters ÷ 4, plus 1,200 tokens per image on web and 1,000 on Android.

## The offline queue

```mermaid
stateDiagram-v2
  [*] --> Drafted: item saved (Firestore offline cache)
  Drafted --> Queued: needs a cloud step (photo check, or re-draft after rules)
  Queued --> Running: connectivity != offline
  Running --> Queued: signal dropped mid-call (kept, pill says Waiting for signal)
  Running --> Done: cloud answered, cloud_tasks.Tn.done_key written
  Running --> Failed: real error (not signal); after 8 tries on Android
  Done --> [*]
```

## Offline from the first tap

The web app is an installable PWA with its own service worker ([`apps/web/public/sw.js`](apps/web/public/sw.js)), so Capture opens in a basement even if the tab was closed:

| What | Strategy | Why |
|---|---|---|
| Page loads (`/capture`, `/app`, …) | Network first, then the cached app shell | Fresh when online, never a dinosaur page offline |
| Every built chunk | Pre-cached at install from `asset-manifest.json`, written by a small Vite plugin at build time | Any screen opens offline, not only the ones already visited |
| Fonts, icons, eval fixtures | Stale-while-revalidate | Instant, and updated in the background |
| MediaPipe hand-tracking runtime and model | Cache first | Several MB, fetched once |
| Firebase, AI Logic, Google APIs | Never cached by the worker | Firestore has its own offline cache; AI calls are routed by the Smart Router |

The field screens (punch list, item, Capture, walks) are in the main bundle rather than lazy chunks, so a cold offline start never waits on a dynamic import.

## The Hybrid Console

[`/console`](https://snagproof-hybrid.web.app/console) makes the routing visible and testable on any machine:

- **This device:** signal, Gemini Nano status (with a download button when it is downloadable), App Check mode and battery.
- **Switches:** no signal, private site, force cloud and force on-device. They change the same state the app uses, and Remote Config changes arrive in real time.
- **Where each task runs now:** all twelve tasks routed live by the real `route()` function, with the mode and the reason sentence.
- **Calls this session:** every real call with where it ran, the model, latency and cost, plus a button that runs a real T2 draft.

**Private site** is also a switch on Capture. With it on, T1, T2, T6, T9, T10 and T11 run only on the device. Without a ready on-device model, sorting and trade messages fall back to rules, and the other tasks show "Held on this device" instead of going to the cloud. Photo checks still go to the cloud, because the photo is the evidence a trade is paid on.

## Data model

```mermaid
erDiagram
  PROJECT ||--o{ ITEM : has
  PROJECT ||--o{ WALK : has
  PROJECT ||--o{ DISPATCH : sends
  PROJECT ||--o{ AUDIT : "written by Functions only"
  WALK ||--o{ TURN : "sentences"
  WALK ||--o{ MODEL_CALL : "every AI call"
  ITEM ||--o| VERIFICATION : "cloud check"
  PROJECT {
    string name
    string[] member_uids
    map roles "uid -> pm | inspector"
    string[] rooms
    map counts "kept by Functions"
  }
  ITEM {
    int number
    string title
    string trade
    string room
    string severity
    string status "open | needs_review | dispatched | closed"
    map evidence "frame_gs, frame_url, pointer"
    map provenance "drafted_by: inference_source, model, router_explain, latency_ms"
    map cloud_tasks "Tn: done_key"
  }
  MODEL_CALL {
    string task "T1..T12"
    string inference_source "on_device | in_cloud | rules"
    string model
    string router_reason
    int latency_ms
    float est_cost_usd
  }
```

## Security model

| Layer | What it does |
|---|---|
| **App Check** | Required by Firebase AI Logic. reCAPTCHA Enterprise on the web, Play Integrity on Android, and registered debug tokens for judge builds and the extension. `useLimitedUseAppCheckTokens: true` everywhere. |
| **Authentication** | Anonymous sign-in for judges and first-run users (one shared sign-in promise; see decision 9), plus Google and email. |
| **Firestore rules** | Per-project membership and roles. Inspectors draft and edit items but can't sign off by hand. An inspector can close a re-walk item only when its closure records `closure.confirm.shows_fixed == 'yes'` (the cloud check's result the app writes); otherwise only a PM can. Only Functions write the audit log, and only PMs read project secrets. **13 emulator tests** in [`tests/rules`](tests/rules). |
| **Storage rules** | Project members only, cross-checked against Firestore membership. JPEG, PNG, MP4, WAV and PDF only, under 25 MB. |
| **Privacy routing** | A private-site project keeps T1, T2, T6, T9, T10 and T11 on the device (`ONLY_ON_DEVICE`) and never sends that text to the cloud. |

## Remote Config

| Parameter | Default | Effect |
|---|---|---|
| `route_T1` … `route_T12` | per the task table | The inference mode for each task |
| `router_force_cloud`, `router_force_on_device` | `false` | The A/B switches the eval uses |
| `kill_T1` … `kill_T12` | `false` | Turn a task off without a release |
| `model_cloud_text`, `model_cloud_vision`, `model_cloud_compare`, `model_cloud_av` | `gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-4-hydrogen`, `gemini-3.8-flash` | Which cloud model each kind of job uses |
| `token_budget_android`, `_ios`, `_web` | 3600, 3700, 8500 | When a prompt is too long for on-device |
| `router_battery_floor_pct` | 15 | Below this, prefer the cloud |

Real-time updates (`onConfigUpdate`) apply changes to open tabs without a reload.

## Prompts and structured output

| Task | Input | Output schema | On-device budget |
|---|---|---|---|
| T1 sort a sentence | sentence, previous sentence, current room, project rooms, 3 examples | `{kind, room, continues_previous, defects[], claimed}` | about 700 tokens in, 120 out |
| T2 draft an item | quote, defect, room, one JPEG (Android, Chrome), 3 examples | `{title, description, location_detail, action, trade (12 values), severity, room, confidence}` | about 1,300 tokens + image in, 220 out |
| T3 photo pre-check | title, description, one JPEG | `{frame_shows_defect, issue}` | 500 + image in, 60 out |
| T4 cloud verify | quote, item JSON, JPEG | `{consistent, frame_shows_defect, issues[], suggested_fix, rationale}` | cloud only |
| T9 owner update | counts, safety items, up to 60 item lines | streamed plain text | 8,500 on Chrome, then cloud |
| T10 trade message | trade, company, counts | `{subject, intro}` | small |
| T11 extract items (extension) | selected text, up to 6,000 tokens | `{items[]: title, room, trade, severity, quote}` | split when longer |
| T12 video sweep | frames sampled from a walk video (in order) | `{findings[]: title, room, trade (12), severity, frame}` | cloud only; several images in |

On web, the same `Schema` object is sent as the cloud `responseSchema` and as Chrome's on-device `responseConstraint`. On Android, the data classes are `@Generable` and called with `generateObject(X.firebaseAISchema(), …)`. Prompts live in [`apps/web/src/ai/prompts.ts`](apps/web/src/ai/prompts.ts) and the Android `prompts` package.

## Technology map

| Technology | Used for |
|---|---|
| **Firebase AI Logic** (JS `firebase@13.4.0`, `@firebase/ai@3.1.0`; Android `firebase-ai` 18.2.0, `firebase-ai-ondevice` 16.0.0-beta08) | Every model call, with `InferenceMode` routing, `inferenceSource`, `initializeDeviceModel()`, `onDeviceExtension.checkStatus()/download()/warmUp()`, structured output and streaming |
| **Gemini Nano** (AICore on Android; built-in AI in Chrome) | On-device T1, T2, T3, T9, T10, T11 |
| **Gemini 3.5 Flash-Lite, 3.8 Flash** via the Agent Platform backend | Cloud fallback, cloud verification (T4) |
| **App Check** (reCAPTCHA Enterprise, Play Integrity, debug) | Protects every AI Logic call; limited-use tokens |
| **Cloud Firestore** | Offline-first data (`persistentLocalCache` with multi-tab), real-time `onSnapshot` sync, security rules |
| **Cloud Storage** | Evidence photos |
| **Cloud Functions** (2nd gen, Node 22) | `onItemWritten`: server-written audit log per changed field and live project counts. `onModelCallCreated`: per-walk stats (calls on device, in the cloud, with rules, latency and cost). `dispatchToTrade`: a callable with `enforceAppCheck` and `consumeAppCheckToken` (replay protection) that checks membership, posts to Slack or returns the share text, and marks items sent |
| **Remote Config** | Routing, kill switches, model names, budgets, with real-time updates |
| **Authentication** | Anonymous, Google, email |
| **Hosting** | Web app, public site, Android judge APK |
| **Web Speech API** (`processLocally`), **Android `SpeechRecognizer`** | On-device speech to text |
| **MediaPipe Hand Landmarker** (Android natively; Chrome via WebAssembly and the GPU delegate) | Fingertip hold detection (index fingertip still for 0.4 s or more while the finger is extended), linking a pointed spot to the spoken defect and marking it on the evidence photo |
| **CameraX**, **WorkManager**, **Jetpack Compose** | Android capture, offline cloud queue, UI |
| **React 19**, **TanStack Query**, **Vite**, **Tailwind** | Web app |
| **Chrome MV3** side panel, context menus, `chrome.scripting` | Extension |
| **Playwright**, **Python** (scipy Hungarian matching) | The routing eval |
| **Vitest**, **JUnit**, **Firebase emulators** | 165 web tests, 62 Android tests, 13 security-rules tests, 13 Cloud Functions tests (10 unit, 3 emulator) |

## Engineering decisions

The full decision log, with alternatives and reasons, is in [`docs/DECISIONS.md`](docs/DECISIONS.md). In short:
1. On-device first for live drafting, cloud for verification.
2. The device can flag but only the cloud clears.
3. One router as a pure, tested function.
4. Cloud through the Agent Platform backend.
5. App Check everywhere with limited-use tokens.
6. Rules keep the walk going and heal on reconnect.
7. The queue runs each task once and never loses one when signal flaps.
8. Check first, upload second.
9. One shared anonymous sign-in.
10. Security rules written to be provable, and tested.
11. Every call is logged by the app.
12. Real-time sync everywhere it helps.
13. An eval where only the routing changes.
14. A clear roadmap: iOS with Apple Foundation Models, and defect outlines.
15. Offline from the first tap: a service worker that pre-caches every chunk.
16. One console that runs the real router, not a mock-up of it.

## The numbers

Every number below comes from [`eval/score.py`](eval/score.py) over the run files in [`eval/results/`](eval/results). The same labelled sentences go through every mode; only the routing changes. Full report: [`eval/report.md`](eval/report.md).

<!-- eval:start -->
| Platform | Routing | Where the calls ran | Defects found | Trade right | Room right | Severity right | Re-walk "it's fixed" read right | T2 draft p50 | Cloud cost per run |
|---|---|---|---|---|---|---|---|---|---|
| web | hybrid | 0 on device, 47 cloud | 14/14 | 11/11 | 11/11 | 11/11 | 12/12 | 1915 ms | $0.0155 |
| web | cloud | 0 on device, 47 cloud | 14/14 | 10/11 | 11/11 | 10/11 | 12/12 | 2009 ms | $0.0155 |
| web | rules | 0 on device, 0 cloud, 45 rules | 14/14 | 11/11 | 11/11 | 9/11 | 12/12 | n/a | $0.0000 |

Text-only runs over 3 labelled walks (14 defects, 12 re-walk statements). Every mode found all 14 real defects (precision 0.82 for hybrid and cloud, 0.93 for rules). Hybrid and cloud shared the same routing in this run, so the comparison shows that routing adds no correctness cost. The rules row is the no-model fallback; its keyword map was tuned on these walks, so read it as in-sample. Prompt-example items are left out of the field columns, and "Where the calls ran" comes from each response's inferenceSource.
<!-- eval:end -->

Reproduce:

```bash
pnpm -C apps/web dev                       # http://localhost:5173
APPCHECK_DEBUG_TOKEN=<token> CHROME_PATH=<chrome> node apps/web/scripts/run-eval.ts http://localhost:5173 hybrid cloud on_device rules
uv run python eval/score.py                # writes eval/report.md and eval/report.json
```

To run the eval with Gemini Nano on the device, open `/eval` in Chrome 148+ with Gemini Nano (desktop that meets the hardware requirements), pick a routing mode and download the results file.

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
pnpm -C apps/web test         # 165 tests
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
./gradlew :app:testDebugUnitTest  # 62 tests: router, re-walk, pointing, keyword rules
```

On-device inference uses `firebase-ai` 18.2.0 with `firebase-ai-ondevice` (Gemini Nano through AICore) on supported phones: Pixel 9, 10 and 11, Galaxy S25 and S26, and others. On other phones the same app runs through the cloud and queues work offline.

What the Android app does: CameraX capture with a 6-second frame ring and the sharpest frame picked per defect; continuous on-device speech recognition (or "Type instead"); MediaPipe hand tracking that pairs a held fingertip with the defect being described and marks it on the evidence photo; T1/T2/T3 through the hybrid model with `@Generable` structured output; every call logged with `inferenceSource`; a WorkManager queue that uploads the photo and runs the cloud check once per item when there's a connection; the re-walk check (T6 matches each "it's fixed" to an open item, T7 compares before and after in the cloud, T8 confirms before any sign-off, and a false fix goes back to Needs a look); onboarding with the Gemini Nano status, download and warm-up; settings to force cloud, force on-device, simulate no signal, private site and Sun mode.

### Chrome extension

```bash
pnpm -C apps/extension install && pnpm -C apps/extension build
```

Then go to `chrome://extensions`, turn on Developer mode, click **Load unpacked** and choose `apps/extension/dist` (or unzip the release zip). Requires Chrome 138+. Select text on any page and choose **Find punch items with Snagproof**, draft a trade message, or select a GC or owner email and **draft the reply** from the side panel. The extension asks once for the App Check debug token. Details: [`apps/extension/README.md`](apps/extension/README.md).

### Firebase project

Cloud Functions: `cd functions && npm install && npm test`, then `firebase deploy --only functions`. Because `dispatchToTrade` consumes single-use App Check tokens, the Functions runtime service account needs the **Firebase App Check Token Verifier** role (`roles/firebaseappcheck.tokenVerifier`).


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
- The Android field app: live capture, on-device speech, on-device drafting with the camera frame, an offline queue, cloud verification on reconnect, and the re-walk check.
- The offline PWA (a service worker that pre-caches the whole app), the Hybrid Console and the private-site switch.
- Capture on Chrome, the PM dashboard on Firestore, the owner update and trade messages, and the Chrome extension (find punch items, trade messages, and replies to GCs and owners).
- New prompts and response schemas sized for on-device limits, and the rules fallback for when no model can run.
- The Firebase setup: App Check (Play Integrity, reCAPTCHA Enterprise, debug tokens), Auth, Firestore and Storage rules, Remote Config routing and kill switches, and Hosting.
- The routing eval: the same labelled items scored on device, in the cloud and hybrid.
- The design system and the public site, with a scroll-driven 3D tour of camera glasses through a walk and other jobs.

## License

[Apache-2.0](LICENSE)
