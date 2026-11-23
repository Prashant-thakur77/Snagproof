# Snagproof for Chrome

A side panel that finds punch items in any text on the web and drafts messages to trades. It uses Firebase AI Logic hybrid inference: Gemini Nano runs inside Chrome when it can, and Gemini in the cloud takes over when it can't. Every result shows where it ran.

## What it does

- **Find punch items.** Select text on any page (an architect's email, meeting notes, a site report), right-click and choose **Find punch items with Snagproof**. You can also open the panel and press **Use the selected text**, or paste the text. Each item comes back with its title, room, trade, severity and the quote it came from, and you can edit all of them. **Copy as punch list** puts plain text on the clipboard. **Save to my project** needs Firebase Auth anonymous sign-in. When that isn't enabled, the panel says so and Copy still works.
- **Draft a trade message.** Pick the trade, company, item count and safety count. You get a subject and a short intro you can edit, then **Copy** or **Insert into the page** (it goes into the text box or editable area that has focus in the current tab).
- **Model status.** The header shows whether Gemini Nano is available (`LanguageModel.availability()`). When Chrome can download the model, a **Download the on-device model** button appears and shows progress. The header also shows **Online** or **No signal**.
- **Where it ran.** Each result has a pill: **On device**, **Cloud**, **Rules, no AI** or **Waiting for signal**, with the time taken. Tap **Why here?** to see the Smart Router's reason. **Calls this session** lists every call with where it ran and how long it took.

## Requirements

- Chrome 138 or later (the manifest sets `minimum_chrome_version: "138"`).
- For on-device runs, a computer that meets Chrome's Gemini Nano requirements (enough free disk space for the model, a supported GPU or enough RAM and CPU). Check `chrome://on-device-internals`. Without Gemini Nano every call goes to the cloud, and the pill says **Cloud**.
- A Firebase App Check debug token. The Devpost testing notes have one.

## Install (load unpacked)

1. Download `snagproof-extension.zip` from the release and unzip it. To build it yourself: `pnpm install && pnpm build`, which writes `apps/extension/dist/`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the unzipped folder (the one that contains `manifest.json`).
4. Pin Snagproof and click its toolbar icon. The side panel opens.

## App Check debug token (one step on first run)

Firebase AI Logic requires App Check. The web app uses reCAPTCHA Enterprise, but that needs a web domain, and an extension page (`chrome-extension://…`) doesn't have one. The extension uses the App Check **debug provider** instead:

1. On first open, the panel asks for **App Check debug token (from the Devpost testing notes)**.
2. Paste the token and press **Save and start**. It is kept in `chrome.storage.local` in this browser only, and set as `self.FIREBASE_APPCHECK_DEBUG_TOKEN` before App Check starts.
3. To use a different token, choose **Change App Check token** at the bottom of the panel.

No token ships inside the extension.

## What runs where

| Step | Where |
|---|---|
| Find punch items (T11) | `PREFER_ON_DEVICE`: Gemini Nano in Chrome, with a JSON schema as `responseConstraint`. Falls back to Gemini in the cloud through Firebase AI Logic when Nano isn't ready. With no signal it runs only on device. Without the model it waits for signal. |
| Trade message (T10) | `PREFER_ON_DEVICE` like T11. With no signal and no model, a rules template writes the draft (pill: **Rules, no AI**). |
| Smart Router | Runs in the panel and decides the mode from connectivity, model availability, text length and the Remote Config defaults bundled with the app. It is the same decision table as the web and Android apps. |
| Background service worker | No AI. It only opens the panel and hands it the selected text, because the Prompt API isn't available in service workers. |

Cloud calls use Firebase AI Logic with the Gemini API on Agent Platform (`AgentPlatformBackend('global')`) and limited-use App Check tokens. The model is `gemini-3.5-flash-lite`.

## Permissions

`sidePanel` (the panel), `storage` (token and preferences), `activeTab` + `scripting` (read the selection and insert a message, only in the tab where you opened Snagproof), `contextMenus` (the right-click item).

## Development

```sh
pnpm install
pnpm build                                   # type-checks and builds to dist/
pnpm icons                                   # re-renders public/icons from .design/logo/snagproof-mark.svg
APPCHECK_DEBUG_TOKEN=<token> CHROMIUM_PATH=<chromium> pnpm test:e2e   # loads dist/ in Chromium and saves screenshots
```

The Smart Router, prompts, schemas and Remote Config defaults in `src/shared/` are copies of the web app's modules (`apps/web/src/ai/` and `apps/web/src/firebase/`).
