# Engineering decisions

Each entry records the decision, the alternatives and why. Code references point to where the decision lives.

## 1. On-device first for live drafting, cloud for verification

**Decision.** Sorting each sentence (T1) and drafting each item (T2) prefer the on-device model. Checking an item against its photo (T4) and before/after comparisons (T7, T8) run only in the cloud.

**Why.** Drafting happens every few seconds, in places with no signal, on words that are often private, so latency, availability and privacy all favour the device. Verification happens once per item, can wait for signal, and decides what a trade is paid to fix, so it gets the strongest vision model.

**Alternatives.**
- *Cloud for everything:* fails in basements, and every sentence costs money.
- *On-device for everything:* the on-device model takes at most one image on Android and none on iOS, and the verifier must be strong.

**Where.** Router defaults in [`remoteconfig.template.json`](../remoteconfig.template.json) and [`apps/web/src/firebase/rcDefaults.ts`](../apps/web/src/firebase/rcDefaults.ts).

## 2. Asymmetric trust: the device can flag, only the cloud clears

**Decision.** The on-device photo pre-check (T3) can move an item to "Needs a look", but it can never mark an item as checked. Only T4 in the cloud can. Sign-off on a re-walk additionally requires the closure to record the cloud confirmation's "yes"; the Firestore rules let an inspector close a re-walk item only when `closure.confirm.shows_fixed == 'yes'` is present (a PM can still close by hand).

**Why.** A false "fine" is expensive: the trade gets paid and the owner finds the defect at move-in. A false "look again" costs a PM a few seconds. The cheap model is allowed to make only the cheap mistake.

**Where.**
- [`apps/web/src/features/capture/session.ts`](../apps/web/src/features/capture/session.ts) (T3 handling)
- [`firestore.rules`](../firestore.rules) (`allow update` on items)

## 3. One router, one decision table, pure functions

**Decision.** Routing is a pure function `route(RouteInput) → RouteDecision` with a fixed rule order, implemented in TypeScript (web and extension) and Kotlin (Android) from the same table. Every decision carries a reason code and a sentence that the UI shows.

**Why.** Hybrid behaviour must be predictable, testable and explainable. A pure function can be unit-tested without a model (18 web tests, 38 Android tests). The explanation sentence keeps the product honest: "On-device model not ready: the cloud steps in".

**Where.**
- [`apps/web/src/ai/router.ts`](../apps/web/src/ai/router.ts) and [`router.test.ts`](../apps/web/src/ai/router.test.ts)
- `apps/android/app/src/main/kotlin/app/snagproof/router/`

## 4. The Vertex AI (Agent Platform) backend through Firebase AI Logic

**Decision.** Cloud inference uses Firebase AI Logic's Agent Platform backend (`AgentPlatformBackend('global')` on web, `GenerativeBackend.agentPlatform("global")` on Android) instead of the Gemini Developer API backend.

**Why.** The project is on the Blaze plan. The Developer API's paid tier needs separately bought prepay credits; the Agent Platform backend bills through the same Blaze account. The client code and the hybrid API are the same either way, and `VITE_AI_BACKEND=googleai` switches back.

## 5. App Check everywhere, with limited-use tokens

**Decision.** App Check is initialised before any Firebase AI Logic call on every client, with `useLimitedUseAppCheckTokens: true`.

| Platform | App Check provider |
|---|---|
| Web | reCAPTCHA Enterprise |
| Android | Play Integrity |
| Judge builds, local dev, Chrome extension | Debug provider with registered tokens (reCAPTCHA can't run on `chrome-extension://` origins) |

**Why.** AI Logic calls cost money and App Check enforcement is required. Limited-use tokens shrink the replay window.

## 6. When no model can run, rules keep the walk going

**Decision.** If there is no signal and no on-device model, T1 and T2 fall back to keyword rules: defect words, a keyword-to-trade map and a severity map. The item is marked "Needs a look". When signal returns, the item is re-drafted by the model automatically.

**Why.** An inspector must never be blocked mid-walk. A rough item that heals itself beats a missing one.

**Where.** `classifyByRules` and `draftByRules` in [`apps/web/src/ai/prompts.ts`](../apps/web/src/ai/prompts.ts); `redraft` in [`session.ts`](../apps/web/src/features/capture/session.ts).

## 7. Queue semantics: once per item and task, and never lost when signal flaps

**Decision.** Cloud work waits in a per-walk queue:
- **Web:** in memory.
- **Android:** WorkManager, constrained to a connected network.

A task leaves the queue only when it completes. If signal drops mid-task, it stays queued and its pill says "Waiting for signal". Each finished task writes `cloud_tasks.<task>.done_key` on the item, so it runs once even if two devices sync.

**Why.** Basements mean flapping signal. The first version dropped a check that was interrupted mid-flight; the film run found it, and the fix is in the drain loop.

## 8. Check first, upload second

**Decision.** On reconnect the cloud check runs on the in-memory photo first, and the photo is uploaded to Cloud Storage afterwards, capped at 8 seconds.

**Why.** The moment that matters to the user is the pill flipping to "Cloud · checked". Uploads are slower and can be retried.

## 9. One shared anonymous sign-in

**Decision.** `ensureSignedIn()` is a single shared promise that awaits `auth.authStateReady()` before signing in.

**Why.** Two screens signing in at the same moment created two anonymous users. Firestore then sent the second user's token for the first user's project, and the rules rightly refused the write. Found on the live site.

**Where.** [`apps/web/src/firebase/app.ts`](../apps/web/src/firebase/app.ts).

## 10. Security rules written to be provable, and tested

**Decision.** Project reads check `request.auth.uid in resource.data.member_uids`, so "projects I belong to" queries can be proven. Sub-collection wildcards require at least two path segments.

**Why.**
- A `get()`-based membership check can't be evaluated for a query.
- A `{sub=**}` wildcard also matches zero segments, which silently granted writes on the item document itself and bypassed the sign-off rule. The emulator tests found this, and it's fixed.

**Where.** [`firestore.rules`](../firestore.rules), [`tests/rules/rules.test.ts`](../tests/rules/rules.test.ts) (13 tests).

## 11. Every call is logged by the app itself

**Decision.** Every model call is written to `projects/{p}/walks/{w}/modelCalls` with:
- the task
- `inference_source`
- the model
- the router's reason
- latency, tokens and estimated cost

**Why.** The Firebase console's AI monitoring doesn't show on-device calls. "How this walk was processed" and the eval read the same records.

## 12. Real-time everywhere it helps

**Decision.** The dashboard listens to the project's items, walks and dispatches with `onSnapshot`. Remote Config uses `onConfigUpdate`. The owner update streams with `generateContentStream`.

**Why.**
- An item drafted on a phone in a basement should appear on the PM's screen when that phone syncs, with no reload.
- A routing change made in the console should reach open tabs within seconds.

## 13. An honest eval: the same items in every mode

**Decision.** The eval runs the same labelled sentences through hybrid, on-device-only, cloud-only and rules-only routing, flipped by Remote Config switches. One scorer (Hungarian matching) produces every number in the README. The rules fallback's numbers are labelled in-sample, because its keyword map was written with these walks in view.

**Where.** [`eval/score.py`](../eval/score.py), [`apps/web/src/pages/EvalPage.tsx`](../apps/web/src/pages/EvalPage.tsx).

## 14. Roadmap

- **iOS with Apple Foundation Models.** The router already carries the iOS token budget and input rules, so the same decision table drives it.
- **Defect outlines (T5).** The prompt and schema are designed; the re-walk check (T6 match, T7 before/after, T8 confirm) already ships on both Chrome and Android.

## 15. Offline from the first tap

**Decision.** A hand-written service worker pre-caches the app shell and every built chunk at install (from an `asset-manifest.json` a Vite plugin writes), and the field screens are in the main bundle rather than lazy-loaded.

**Why.** Firestore's offline cache keeps the data, but the app itself must load with zero bars. Lazy routes failed a cold offline start with "Failed to fetch dynamically imported module" even though the chunk was cached; eager field screens remove that failure.

**Alternatives.** Workbox: more machinery than a 100-line worker with four clear strategies needs.

**Where.** [`apps/web/public/sw.js`](../apps/web/public/sw.js), [`apps/web/vite.config.ts`](../apps/web/vite.config.ts).

## 16. A console that runs the real router

**Decision.** `/console` calls the production `route()` for every task with the live device state, and its switches change the same state the app reads. The private site is a persisted switch that every call honours.

**Why.** A diagram of routing can drift from the code. Running the real function means what a judge sees is what the app does. Private-site holds are labelled "Held on this device", not "Waiting for signal", because no amount of signal will send them to the cloud.

**Where.** [`apps/web/src/pages/ConsolePage.tsx`](../apps/web/src/pages/ConsolePage.tsx), [`apps/web/src/ai/device.ts`](../apps/web/src/ai/device.ts).
