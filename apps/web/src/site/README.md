# Public site

The marketing site lives beside the app in the same Vite build. Routes are in `routes.tsx`; the layout and every page load as their own chunks. Design rules come from `.design/DESIGN.md` ("Tape and Primer, with redline marks").

## Pages

| Route | File | Job |
|---|---|---|
| `/` | `pages/Home.tsx` | The whole story: hero signature, two brains (signal slider), the walk, trust + before/after wipe, proof, platforms, who it's for, get started |
| `/how-it-works` | `pages/HowItWorks.tsx` | The five steps of the walk, capture sources, the re-walk |
| `/hybrid` | `pages/Hybrid.tsx` | Smart Router play (all tasks, move a task), decision order, per-platform table, Say a defect, App Check and Remote Config |
| `/proof` | `pages/Proof.tsx` | Eval numbers from `proof-data.ts`, planted false "fixed", on-device limits, baselines, rerun commands |
| `/field` | `pages/Field.tsx` | Inspectors: capture screen, dead zones, Sun mode toggle, any camera glasses |
| `/pm` | `pages/Pm.tsx` | PMs: punch list with evidence, owner update, trade lists, review queue, audit log, extension (next) |
| `/get-started` | `pages/GetStarted.tsx` | Judges: live app, Capture on Chrome, APK, App Check token, device needs, run locally, known limits |

Shared pieces: `SiteLayout.tsx` (header, menu sheet, footer finale, tape-strip page transition), `ui.tsx` (logo, tape tab, pills, bars, openers), `art.tsx` (kitchen wall, outlines, revision clouds, step drawings), `site.css` (tokens and all styles, scoped under `.sp`).

## Proof numbers

`proof-data.ts` is the only place numbers live, copied from `eval/report.json`. A row with `value: null` shows "Being measured". `scope` lists what the numbers cover (text only, 3 labelled walks, Nano unavailable so hybrid ran in the cloud, rules row in-sample) and is shown above them. When the on-device run lands, fill the `on-device` row, add a mode row, and add lines to `onDeviceMisses`.

## How the hero animation works

`Signature.tsx` draws one scene from a single progress value `p` (0 to 1). `derive(p)` turns it into discrete state: signal bars, the dark "no signal" stage, which items have landed, which pills have flipped to Cloud, thumbnail sharpness, outlines, and the catch panel (revision cloud, struck "Fixed", verdict). CSS transitions animate between states, so the same renderer works in three modes:

- **Desktop (1000 px and up):** the hero is 280vh tall with a sticky 100vh stage; `p` follows scroll through it.
- **Phone:** `p` runs as a 7 s loop (plus a 2.2 s hold on the verdict) while the stage is on screen, with Pause/Play.
- **Reduced motion:** the final state, with a "Step through" button that walks the six states.

## Plays

- Signal slider and router table (`SignalRouter.tsx`, logic in `tasks.ts`): bars 0-4, model ready, private site. On `/hybrid`, tasks can be moved across the chalk line; cloud-only tasks snap back with the reason.
- Before/after wipe (`BeforeAfter.tsx`): a native range input, so keys and touch work.
- Say a defect (`SayDefect.tsx`): loads `src/ai/hybrid.ts` on demand and drafts with the real hybrid runner; falls back to rules.
- Footer wall: click to press numbered tape.
