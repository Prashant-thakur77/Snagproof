# DESIGN: Snagproof

Source of truth for the public site, the web dashboard, the Chrome extension and the Android and iOS apps. Tokens live in `packages/shared/design/tokens.json`; this file explains them. The old root `DESIGN.md` is superseded where the two differ (statuses, tape tab and field rules carry over).

**Direction: Tape and Primer, with redline marks.** A light, sun-readable instrument: primed-drywall ground, graphite type set like hi-vis signage, item numbers in marker on torn blue painter's tape, and a field HUD that shows the signal and where each AI task ran. The cloud speaks in drawing-set redlines: revision clouds, outlines, a struck-through "Fixed".

Chosen from three style tiles (`.design/tiles/`): A won because it is light for sun, its expanded grotesk reads like site signage, and the tape tab makes it unmistakably a punch-list product; B's drawing-set marks join it as the cloud's voice, C (dark core) is kept only as the dead-zone section.

---

## 1. Taste (copied from `taste.md`; read before building anything)

- **IS: Exact** (chalk-line grid, tabular numbers, plain labels) · **Field-tough** (big targets, high contrast, handled materials: tape, pencil, stamp ink) · **Unflappable** (when the bars drop, motion keeps its pace; nothing flashes).
- **NEVER: Corporate-glossy** (no gradients, stock hard-hat photos, glass) · **Toy-cute** (no mascots, bounce, emoji) · **Alarmist** (red only for defects; no warning-banner decoration, no AI sparkle).
- **Feel in motion:** heavy and precise. Pressed on, snapped, stamped. Short travel (8-24 px), expo-out, a tiny settle, no bounce. The chalk-line snap is the one instant move.
- **Material:** primed drywall, blue painter's tape with torn ends, graphite, waxy red pencil, stamp ink, chalk powder, concrete speckle, a little plywood.
- **Lines not to cross:** never draw a defect outline the cloud has not verified; red only for defects and false "fixed" claims; never colour alone (word + icon always); light ground by default; no invented numbers (targets are labelled "target"); no AI vendor names other than Google, Firebase, Gemini, Apple.

## 2. Dials
| | Public site | App screens |
|---|---|---|
| CRAZINESS | 8 | 3 |
| MOTION | 8 | 3 |
| DENSITY | 4 | 6 |
| ART | 7 | 2 |
| PLAY | 8 | 2 |
| CALM | 7 | 8 |

---

## 3. Colour

Every colour is named after its sampled source (`world.md`). OKLCH values in tokens.json. Proportion on public pages: about 70% primer ground, 20% graphite type and linework, 10% tape blue, hi-vis and redline together.

```css
:root {
  /* neutrals: primed drywall + graphite (warm, hue ~70) */
  --primer:        #F6F3EE; /* ground */
  --sheet:         #FDFBF9; /* raised surface: cards, rows, sheets */
  --joint:         #EAE5E0; /* inset: wells, art backdrops, skeletons */
  --hairline:      #D5D0CA; /* lines, borders, grid */
  --graphite:      #1F1C19; /* text, icons, primary button fill */
  --pencil:        #5F5A55; /* quiet text (6.0:1 on primer) */
  --core:          #282622; /* dead-zone section + video inset (concrete core) */
  --core-raised:   #312D29;
  --on-core:       #F3F1EC;
  --on-core-quiet: #B5B0A8;

  /* lead pigment: blue painter's tape */
  --tape:          #6CB2EC; /* tape-tab fill; graphite number on it 7.4:1 */
  --tape-light:    #7ECCFF; /* tape on core (dark) surfaces */
  --tape-ink:      #1A57AD; /* links, focus ring, pointed-here dot, progress */

  /* redline pencil: defects and false "fixed" only */
  --redline:       #D23E47; /* outlines, revision clouds, strike-through (white halo under outlines) */
  --redline-ink:   #B71824; /* red text */
  --redline-tint:  #FBE9E7;

  /* status */
  --stamp:         #147F17; /* Signed off fill / stamp ring (white text 5.0:1) */
  --stamp-ink:     #036819;
  --hivis-orange:  #FF9044; /* Needs a look fill (graphite text 7.5:1) */
  --hivis-orange-ink: #A53E00;

  /* inference states: each has a fill (pill/background) and a text form */
  --inference-on-device:      #CFF846; /* hi-vis lime: runs on the thing you're wearing */
  --inference-on-device-text: #3B5700; /* 6.7:1 on its fill */
  --inference-cloud:          #D9EAFF; /* blueprint paper */
  --inference-cloud-text:     #1E4798; /* 7.1:1 */
  --inference-queued:         #DFDEDB; /* concrete, drawn with a dashed 1.5px border in --inference-queued-text */
  --inference-queued-text:    #4F4D47; /* 6.3:1 */
  --inference-rules:          #EBCFAD; /* plywood / kraft: hand rules, no AI */
  --inference-rules-text:     #6A4723; /* 5.5:1 */
  --inference-checking:       var(--inference-cloud); /* "Checking..." = cloud fill + animated dash */

  /* chalk line (art + router line only, never text) */
  --chalk:         #37AAE3;

  --focus: var(--tape-ink);
}
```

**Meanings (one per colour, everywhere):** tape blue = item identity and pointing; lime = on device; blueprint blue = cloud; concrete dashed = queued for cloud; kraft = rules (no AI); redline = defect / false "fixed"; stamp green = Signed off; hi-vis orange = Needs a look.

**Pills always carry icon + word:** On device (chip icon) · Cloud (cloud icon) · Queued for cloud (hollow clock, dashed border) · Rules (no AI) (ruler icon) · Checking… (cloud + moving dash).

**Sun mode** (app setting, auto-suggested by ambient light on Android): ground `#FFFFFF`, text `#000000`-ish `#0E0C0A`, quiet text `#3A3632` (≥ 10:1), all hairlines `#8E8780`, pills keep fills but text forms darken 15% L; minimum text 7:1.

**Dark (core) surface:** used for the dead-zone section of the site, the video player and the Play-this-moment sheet. Text `--on-core`, quiet `--on-core-quiet` (7.0:1), tape becomes `--tape-light`, on-device lime stays (12.3:1 on core).

Contrast verified with `.design/palette-check.mjs`: every text colour ≥ 4.5:1 on primer, sheet and joint; every pill text ≥ 5.5:1 on its fill.

---

## 4. Type

Two families plus one numeral face, all free, no credit needed (`.design-refs/fonts.md`):
- **Archivo** (variable, wdth 62-125, wght 100-900). Display at wdth 125 / wght 850 = site signage; text at wdth 100 / wght 400.
- **Martian Mono** (variable, wdth 75-112.5, wght 100-800). HUD readouts, pills, data, code.
- **Permanent Marker** (one weight). Numerals 0-9 only, on tape tabs ≥ 15 px. Below 15 px the tab number uses Archivo wdth 125 wght 800.

| Role | Family | Weight / width | Size | px @360 / @1440 | LH | Tracking | Case | Max line |
|---|---|---|---|---|---|---|---|---|
| Hero display | Archivo | 850 / 125 | `clamp(48px, 8.2vw, 132px)` | 48 / 118 | 0.92 | -0.02em | Sentence | 12ch |
| H1 (inner page statement) | Archivo | 850 / 125 | `clamp(40px, 6vw, 96px)` | 40 / 86 | 0.95 | -0.02em | Sentence | 16ch |
| H2 | Archivo | 800 / 125 | `clamp(30px, 4.2vw, 64px)` | 30 / 60 | 1.0 | -0.015em | Sentence | 20ch |
| H3 | Archivo | 700 / 112 | `clamp(21px, 0.9vw + 15px, 28px)` | 21 / 28 | 1.15 | -0.005em | Sentence | 32ch |
| Lead | Archivo | 400 / 100 | `clamp(18px, 0.4vw + 16px, 22px)` | 18 / 22 | 1.45 | 0 | Sentence | 44ch |
| Body | Archivo | 400 / 100 | `clamp(16px, 0.2vw + 15.3px, 18px)` | 16 / 18 | 1.6 | 0 | Sentence | 68ch |
| Small / caption | Archivo | 400 / 100 | `14px` | 14 / 14 | 1.45 | 0 | Sentence | 60ch |
| Readout / label | Martian Mono | 500 / 87.5 | `13px` | 13 / 13 | 1.3 | 0.04em | CAPS in HUD only, else sentence | 40ch |
| Pill | Martian Mono | 600 / 87.5 | `12.5px` (app 13px) | 12.5 / 12.5 | 1 | 0.01em | Sentence | - |
| Button | Archivo | 650 / 100 | `16px` | 16 / 16 | 1 | 0 | Sentence | - |
| Nav | Archivo | 550 / 100 | `15px` | 15 / 15 | 1 | 0 | Sentence | - |
| Proof number | Archivo | 850 / 125, tabular | `clamp(64px, 12vw, 200px)` | 64 / 173 | 0.85 | -0.03em | - | - |
| Tab numeral | Permanent Marker | 400 | 20px on 56x30 tab; 15px on 40x24 | - | 1 | 0 | - | - |
| Code | Martian Mono | 400 / 100 | `14px` | 14 / 14 | 1.5 | 0 | - | 80ch |

Rules: `text-wrap: balance` on headings, `pretty` on paragraphs; tabular numerals (`font-variant-numeric: tabular-nums`) in tables, counters, times and money; no all-caps outside HUD readouts; no eyebrow above every heading (the HUD readout appears once per section at most).

**App screens** (ratio 1.2, field-first): top-level title 28/32 Archivo 800 wdth 125; pushed title 22/28 Archivo 750 wdth 112; card title 17/22 650; row title 16/21 650; body 16/23 400; secondary 14/19 400 pencil; pill 13 Martian Mono 600; tab bar label 12/14 550. Minimum 12 px anywhere; Dynamic Type / font scale to 200%.

---

## 5. Space, shape, grid, layers

- **Spacing (4 px base):** `--space-1:4px --space-2:8px --space-3:12px --space-4:16px --space-5:24px --space-6:32px --space-7:48px --space-8:64px --space-9:96px --space-10:128px --space-11:192px`. Section padding `clamp(64px, 10vw, 160px)`.
- **Grid:** public site 12 columns, max 1440 px, gutters `clamp(16px, 4vw, 56px)`, column gap 24 px; a faint drawing grid (`--hairline` at 40% opacity, 24 px squares) only inside art panels. Phone: 4 columns, 16 px side gutter.
- **Radii by hierarchy:** `--radius-hud: 2px` (HUD panels, inputs on the site, art frames) · `--radius-button: 4px` · `--radius-card: 14px` (app cards, rows) · `--radius-sheet: 20px` (bottom sheets) · `--radius-pill: 999px`. Public pages stay sharp (2-4 px); app screens use 14/20 for comfort.
- **Depth:** 1 px hairline borders, no shadows except sheets and the new-item card over video: `0 8px 24px rgb(31 28 25 / 0.14)`.
- **Touch targets:** 48 dp minimum everywhere, 64 dp for primary field actions (Record 72 dp), 44 px minimum on the public site.
- **Z layers:** `--z-art:0 --z-content:1 --z-dock:20 --z-header:30 --z-menu:40 --z-sheet:50 --z-toast:60 --z-preloader:70`.

---

## 6. Motion system

| Token | Value | Use |
|---|---|---|
| `--dur-snap` | 90ms | chalk-line snap, signal bar step |
| `--dur-press` | 160ms | tape tab press, button press, toggles |
| `--dur-ui` | 280ms | menus, sheets, pills changing state, header |
| `--dur-reveal` | 700ms | section reveals, outline draw, line masks |
| `--dur-show` | 1400ms | logo reveal, stamp, signature beats |
| `--ease-press` | `cubic-bezier(0.16, 1, 0.3, 1)` | default entrance (expo-out) |
| `--ease-exit` | `cubic-bezier(0.7, 0, 0.84, 0)` | exits (run at 70% of the entrance duration) |
| `--ease-snap` | `cubic-bezier(0.9, 0, 0.1, 1)` | chalk line, bar steps |
| `--ease-draw` | `cubic-bezier(0.65, 0, 0.35, 1)` | stroke-dash drawing (outlines, redlines, revision clouds) |

- **Press-on (the house move):** `scale 1.06 → 1` + `rotate(var(--tilt) ± 1.5deg → var(--tilt))` over `--dur-press` with `--ease-press`, followed by a 1 px "smoothed by thumb" translate settle over 120 ms. No bounce.
- **Staggers:** 40-60 ms between list items, 120 ms between pills flipping to Cloud, 80 ms between headline lines.
- **Scroll rules:** only the hero signature pins (desktop, 250vh, `scrub: 0.6`). Everything else reveals once (line masks, outline draws); nothing a visitor is reading moves. Lenis smooth scroll on desktop only, synced to ScrollTrigger; off on touch and under reduced motion.
- **Page transitions:** View Transitions API. Outgoing page fades to primer (`--dur-ui`, exit ease) while a tape strip wipes across the viewport left to right (clip-path, 420 ms); the incoming page's H1 rises from a line mask as the strip leaves. The strip carries the destination's tab number (How it works = 1 ... Get started = 6).
- **Reduced motion:** no pin, no scrub, no travel, no parallax, no preloader. State changes cross-fade at 120 ms; the signature shows its final state with a "Step through" control; drawings appear fully drawn.
- **App screens (MOTION 3):** only the press-on for new items, sheets (280 ms), pill state changes (cross-fade 160 ms) and a 1-second "Checking…" dash. Haptics on item drafted, offline, back online.

---

## 7. Signature moment: "No bars. Still writing."

The home hero. A line drawing of Unit 2B's kitchen wall on primer, a HUD panel top-right (signal meter, mode, queue), and the punch list building in a column on the right.

**Trigger:** desktop, scroll-scrubbed while the hero is pinned (250vh, scrub 0.6). Phone: plays as a 7 s timeline when the hero is 50% in view, with a visible Pause/Replay control; tapping the bars meter scrubs it.

**Timeline (progress 0 → 1):**
1. **0.00-0.15 Going down.** HUD readout types `UNIT 2B · STAIR B · LEVEL B1`. Bars step 4 → 0 (each step `--dur-snap`, `--ease-snap`). At 0, the readout becomes `[ NO SIGNAL ]`, the ground behind the HUD shifts to `--core` (the only dark moment), and the router's chalk line snaps from the Cloud column to the On device column.
2. **0.15-0.55 Items keep landing.** Three times: a pointed-here dot appears at a flaw on the wall drawing; the caption strip shows the spoken line ("Outlet cover's cracked"); a tape tab (7, 8, 9) presses on beside the flaw; the item card slides into the list (24 px travel, `--dur-ui`) with a lime **On device · 1.4 s** pill. Evidence thumbnails are coarse (a 12 px mosaic: the on-device frame). The counter reads `3 checks waiting for signal`.
3. **0.55-0.65 The claim.** A fourth card arrives from the re-walk: item 3, "Grout cracked, Bath", with "Said fixed" and a dashed **Queued for cloud** pill.
4. **0.65-0.80 Back upstairs.** Bars step 0 → 4. The core ground lifts back to primer. Pills flip to **Cloud** one by one (120 ms stagger). Each thumbnail sharpens in four steps (mosaic 12 → 6 → 3 → 1 px), then a verified outline draws around each defect (`--dur-reveal`, `--ease-draw`, white halo first).
5. **0.80-1.00 Caught.** Item 3 opens wide: before and after frames side by side; a red revision cloud draws around the crack in the after frame; the word "Fixed" is struck through in redline (`--dur-reveal`); the verdict sets in: **Marked fixed. Still visible.** (No green stamp here: these are new items; the stamp belongs to `/proof`.) The headline and the CTA "Try the demo project" stay readable throughout, never moving.

**Fallbacks:** reduced motion → the final state (5) with a "Step through" button that cross-fades states 1-5; no JS → a static SVG of state 5 with the headline and CTA; low-power phones → mosaics are CSS `image-rendering: pixelated` on downscaled images, no canvas.

**Copy in the hero:** H1 "No bars. Still writing the punch list." Lead "Point at the problem and say what's wrong. Snagproof drafts the item on your phone in about two seconds, even in a basement. When the bars come back, the cloud checks every item against its photo." CTA "Try the demo project". Secondary link "See what runs where".

---

## 8. Home page motion score

| Region | Entrance | Scroll | Idle life | Response | Exit |
|---|---|---|---|---|---|
| Preloader (first visit only, < 1.6 s) | Mark's bars step 4 → 0 (`--dur-snap` each), log line types `walk started · no signal` | - | - | Skip on any key / tap | Tape tab of the mark presses on (`--dur-press`), panel lifts away (`--dur-ui`, exit) into the hero |
| Header | Logo then nav links rise from line masks, 40 ms stagger | Hides on scroll down, returns on up with primer at 94% + 1 px hairline; mark's bars mirror the hero's signal state | Bars idle at 4 | Nav underline draws as a chalk line (`--dur-snap`) | - |
| Hero (signature) | H1 lines rise from masks (80 ms stagger, `--dur-reveal`), wall drawing draws (`--ease-draw`, 1.2 s), CTA last | Pinned + scrubbed sequence (section 7) | HUD clock ticks; a faint scan line passes the wall every 8 s | Drag the bars meter (play 1) | Unpins; list column slides up into the next section |
| Section dock (bottom centre) | Rises after the hero unpins | Tracks sections: "01 Dead zone · 02 Two brains · 03 The walk · 04 Proof · 05 Who it's for" with a tape-tab active marker sliding (Flip) | - | Click jumps; keyboard focusable | Hides at the footer |
| Two brains (hybrid split) | Two columns, Device and Cloud, draw their ruled headers; chalk line snaps between them | Each of 8 task rows lands in its column as it enters (40 ms stagger) | Chalk line vibrates 1 px every 6 s | Pluck the chalk line (play 2): drag a task across, it snaps, the reason updates | - |
| The walk (how it works, 5 steps) | Each step is a line drawing that resolves into the real app screen as it enters (mask wipe, `--dur-reveal`) | Horizontal row on desktop pinned 120vh, swipe row on phone | - | Hover a step: its tape number lifts 2 px | - |
| Proof | Numbers count up once (`--dur-show`, tabular) in Archivo Expanded, each with its results file path in mono | - | - | Before/after wipe on the caught claim (play 3) | - |
| Who it's for (Field / PM) | Two large panels, left a glove-sized phone screen, right a Chrome window with the extension | Phone screen shows Sun mode toggling once when it enters | - | Hover/tap a panel: its link arrow travels 8 px | - |
| Get started band | Graphite band, three install paths as tape-numbered rows | - | - | Rows press on hover (`--dur-press`) | - |
| Footer finale | Full-width wordmark rises from a mask as the footer enters; the tab on the mark presses on last, then the bars light 1-2-3-4 (back online, calling back to the hero) | Sticky reveal under the page | Bars idle at 4 | Click the wall area of the footer to press on a numbered tape tab (counts up; play 4 easter egg) | - |

---

## 9. Art system: tape, graphite, redline

**Drawing rules**
- Line drawings in graphite at 1.5 px (detail) and 2.5 px (walls, objects); square caps; no fills except primer and joint; no perspective except the isometric unit plan on `/how-it-works`.
- Tape strips: straight long edges, torn short ends (5-7 teeth), rotated -6° to +6°, filled flat `--tape`, numbers in marker. Tape always sits next to the thing it marks.
- Redline: `--redline` at 2.5 px, waxy (a 0.6 px rough offset duplicate at 40% opacity), only around verified defects: outlines, revision clouds (scallops of 10-14 px radius), strike-throughs, the delta triangle with a revision number.
- Chalk line: `--chalk` at 3 px with a 1 px powder halo at 30% opacity; always straight, edge to edge.
- Stamps: double ring or rectangle in `--stamp`, rotated -8° to -12°, uneven ink (SVG turbulence mask), the date in Martian Mono.
- Photos: only real evidence frames from the demo walks; never stock.

**Motif kit (each means one thing)**
| Motif | Meaning | Where |
|---|---|---|
| Tape tab with number | An item | Everywhere an item appears; menu numbers; page-transition strip |
| Pointed-here dot (tape-ink, white halo) | Where the finger pointed | Evidence frames, hero |
| Signal meter (4 bars) | Connectivity | Header mark, hero HUD, footer, `/hybrid` slider |
| Chalk line | A routing decision | Two brains section, `/hybrid` |
| Redline outline / revision cloud | A verified defect | Evidence frames after cloud check |
| Strike-through "Fixed" | A false fixed claim | Hero, `/proof` |
| Green stamp | Signed off | `/proof`, app |
| Dashed concrete box | Waiting for signal | Queued pills, queued tasks |
| Title block (ruled box, mono) | Page identity: unit, walk, sheet number | Inner-page openers, 404 |
| Drawing grid with A/B/1/2 labels | The unit plan | Art panels only |

**Border/pattern:** a drawing grid (24 px, hairline at 40%) for art panels; a tape-strip divider between major sections.
**Data fill:** bars and donuts fill in the inference colours (lime device, blueprint cloud, concrete queued, kraft rules) with the word in the segment or legend.
**Where art stops:** no art behind body text, inside tables, forms, the app's lists, or the dashboard. App screens use only the tape tab, pills, dot and outlines.
**Art colours are tokens** (`--art-line: var(--graphite)`, `--art-tape: var(--tape)`, `--art-red: var(--redline)`, `--art-chalk: var(--chalk)`, `--art-stamp: var(--stamp)`), so a palette change recolours everything.

## 10. Play system

| # | Play | Trigger | Response | Keyboard / touch | Teaches |
|---|---|---|---|---|---|
| 1 | **Signal slider** | Drag the 4-bar meter (hero HUD, `/hybrid`) | Within 100 ms the router re-decides 8 tasks; pills flip; each row shows its reason ("No signal: queued", "Too long for on-device: cloud") | Arrow keys step 0-4; drag on touch; reset button | What runs where and why |
| 2 | **Pluck the chalk line** | Drag a task row across the chalk line (Two brains, `/hybrid`) | Line snaps (`--dur-snap`), task lands in the other column, cost / latency / privacy readout updates; forbidden moves (photo localisation on device) snap back with the reason | Focus a row, Enter toggles side; tap toggles | The tradeoffs behind the Smart Router |
| 3 | **Before/after wipe** | Drag the handle over the caught claim (`/proof`, home Proof) | Before and after frames wipe; at the end the revision cloud draws | Arrow keys move 10%; touch drag | Why "it's fixed" needs a check |
| 4 | **Say a defect** | Type or say "the cabinet door rubs the frame" (`/hybrid`) | Drafts title, trade, room, severity. Uses Chrome's on-device Gemini Nano when available (pill **On device**), otherwise a cached answer (pill **Rules (no AI)**, stated plainly) | Text field, Enter; mic button optional | The on-device draft is real and fast |
| Easter egg | Press tape on the footer wall | Click/tap | A numbered tab presses on; a counter counts | Enter on the focused wall | - |

All plays: obvious affordance + one-line instruction, reset, never required to read the page.

---

## 11. Components

**Shared product components (every platform):** `InferencePill` (5 states, tap → "Why here?" sheet) · `TapeTab` (56x30 / 40x24 / 32x20; numeral rules in §4; status badge top-right: orange dot = Needs a look, green check = Signed off) · `EvidencePhoto` (frame + verified outline + dot, "Outlines on/off") · `StatusPill` (Open / Needs a look / Signed off) · `SignalBar` (bars + "3 checks waiting for signal") · `ModelStatusCard` · `EmptyState` / `ErrorState` / `OfflineBanner` (offline banner: concrete fill, dashed edge, never red).

**Public site:**
- **Header:** mark + wordmark left; nav: How it works, Hybrid, Proof, Field, PMs; right: "Try the demo project" (graphite button). Hides on scroll down. Mobile: mark + "Menu" button (48 px).
- **Menu (mobile + desktop overflow):** full-screen primer sheet, clip-path wipe from the button (`--dur-ui`), links as a numbered list with tape tabs as numbers (1 How it works ... 6 Get started), hairlines between; link hover draws a chalk underline; focus trapped, Esc closes, background scroll locked.
- **HUD panel:** 2 px radius, hairline border, Martian Mono readouts, bracket corners; one per page opener.
- **Section dock:** bottom-centre, graphite at 92%, 48 px tall, numbered sections, tape-tab active marker.
- **Proof number:** huge numeral + one-line meaning + results-file path in mono + "target" label until the eval number exists.
- **Before/after slider:** custom (GSAP Draggable), keyboard arrows, aria-valuenow.
- **Walk steps row:** pinned horizontal on desktop, Embla swipe on phone, progress line drawn as chalk.
- **Install rows** (`/get-started`): tape number, title, one line, primary action button, copyable command in mono with "Copied" tick.
- **Footer:** four columns (Product, For, Proof, Get started) + giant wordmark + "Built with Firebase AI Logic and Gemini" in plain text; the finale per §8.
- **Preloader:** §8; skipped on repeat visits (sessionStorage, wrapped in try/catch).
- **Cursor:** native cursor; over the wall art it becomes a pointed-here dot with the label "Point" (desktop only).
- **Forms:** none on the public site beyond Play 4's text field (floating label, focus ring `--focus` 2 px + 2 px offset).
- **404:** see sitemap.

**App screens:** follow the root `DESIGN.md` screen specs with these tokens: primer ground, sheet cards (14 px radius, hairline), tape tabs, pills, 16 px body, 48/64/72 dp targets, Sun mode, MOTION 3.

---

## 12. Sitemap (public site)

Every page: shared header, menu, footer, page transition, an opener with H1 + lead + HUD readout + title block, then its own story.

| Route | Job | Section order | Page's own motion |
|---|---|---|---|
| `/` | Tell the whole story in one page and send to the demo | 1 Hero signature · 2 Two brains (hybrid split, play 2) · 3 The walk in 5 steps · 4 Proof (3 numbers + wipe) · 5 Who it's for (Field / PM) · 6 Get started band · Footer finale | §8 score |
| `/how-it-works` | The walk step by step, field to trade | Opener "Walk it once. Get a punch list with proof." · Isometric unit plan with tape tabs (draws in) · Steps: Point and say → Drafted on device → Synced → Checked in the cloud → Sent to each trade, each a drawing resolving into the real screen · Any glasses or a phone (capture sources) · Re-walk and the false "fixed" · CTA | Unit plan draws on load; each step resolves drawing → screen on entry; re-walk section replays the strike-through once |
| `/hybrid` | On-device vs cloud and the Smart Router | Opener "Two brains. One list." · Signal slider + router table (play 1) · Task map: 11 tasks, where each runs and why (chalk line, play 2) · Platforms: Gemini Nano on Android and Chrome, Apple Foundation Models on iOS, Gemini in the cloud through Firebase AI Logic · Token budgets and fallbacks · Say a defect (play 4) · Privacy: what stays on the phone | Router rows flip in real time; nothing else animates while the visitor plays |
| `/proof` | The eval numbers, each traced to a file | Opener "Every number comes from a script." · Offline success N/N · False "fixed" caught k/k (before/after wipe, play 3) · Cost, speed, on-device share (bar in inference colours) · Baselines (manual write-up, cloud-only, on-device-only) · How to rerun (command + results path) | Numbers count up once; stamp lands on signed-off examples |
| `/field` | For inspectors and supers | Opener "Gloves on. One hand free. No bars." · Capture screen at phone scale with the 72 dp Record button · Dead zones (core-dark band) · Sun mode before/after toggle · Voice commands list · Any camera glasses · Get the Android app | Sun mode toggle animates the screen; dead-zone band is the one dark section |
| `/pm` | For project managers: dashboard + Chrome extension | Opener "What's open, who owns it, the proof." · Dashboard two-pane screenshot with callouts · Extension: select an email → punch items (side panel demo) · Trade lists and owner update ("Kept on this laptop") · Evidence chain · Open the dashboard | Extension demo plays once as a 5-step sequence on entry |
| `/get-started` | For judges: everything needed in two minutes | Opener "Try it in two minutes." · 1 Live web app (demo project, no sign-up) · 2 Android APK (QR + link) · 3 Chrome extension (load unpacked steps) · 4 iOS (TestFlight or build steps) · Setup from source (commands) · Known limits | Rows press on; copy buttons tick |
| 404 | A designed dead zone | Title block "Sheet not found" · bars at 0, `[ NO SIGNAL ]` · "No signal here. This page isn't on the drawings." · Press tape on the wall (easter egg) · Links home and to the demo | Bars blink once to 0; nothing else |

The FAQ from PLAN.md folds into `/get-started` (Known limits) and `/hybrid` (privacy) unless content grows.

---

## 13. Logo

- **Mark** (`.design/logo/snagproof-mark.svg`): three signal bars, the first solid and two hollow (the signal dropping), with the fourth bar replaced by a torn strip of painter's tape carrying a graphite check. The work got done even with one bar. Bars use `currentColor`; tape uses `--tape`; the check uses `--tab-ink` (always graphite, also on dark).
- **Wordmark** (`.design/logo/snagproof-wordmark.svg`): the mark + "Snagproof" outlined from Archivo wdth 125 wght 850, tracking -0.02em.
- **Minimum size:** mark 16 px (bars merge below that); wordmark 96 px wide. Clear space = one bar width.
- **Motion set:** preloader reveal (bars step down 4 → 1, tape presses on, check draws 300 ms; total 1.2 s); header scroll state (mark only, wordmark collapses with a 280 ms mask); hover (bars step 1 → 4 → 1 over 360 ms); loading/working (bars cycle 0-4 at 90 ms steps, "Checking…"); footer large version (finale in §8); reduced motion: static mark.
- Options considered: `option-1-tape-check.svg` (generic checkmark), `option-3-stamp-line.svg` (too much like a badge); option 2 chosen because it carries both halves of the story.
