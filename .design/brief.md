# Brief: Snagproof

## Subject
Snagproof is a construction punch-walk tool. An inspector walks a unit with any camera glasses or a phone, points at each problem and says what's wrong. Items are drafted on the device as they speak, even with zero bars in a basement or stairwell. When signal returns, the cloud checks every item against its photo, outlines the defect, and catches "it's fixed" claims that are not true. Each trade gets its own list.

## Audience
- **Site inspectors and superintendents** (field): gloves on, one hand busy, bright sun or a dark core with no Wi-Fi. They judge a tool in ten seconds by whether it slows them down.
- **Project managers** (desk, Chrome): own the list and the retainage, chase trades, report to the owner.
- **Trades**: receive a link with the photo, the spot and what to do.
- **Owners**: release the last 5-10% of payment at sign-off.
- **Hackathon judges** (this week): open the home page, maybe one more page, then the live app. They must see the hybrid on-device/cloud story in the first screen.

## The one job of the site
Make a visitor understand, in five seconds, that Snagproof keeps writing the punch list when the bars drop to zero, and that the cloud later checks the work and catches false "fixed" claims. Then send them into the product.

**Primary CTA:** "Try the demo project" (opens the live web app on the demo project, no sign-up).
**Secondary CTA:** "Get the Android app" / "Add the Chrome extension" (on `/get-started`).

## The subject's world (short; full board in `world.md`)
Primed drywall, blue painter's tape with numbers in marker, red redline pencil on drawings, chalk lines snapped across slabs, hi-vis vests, concrete cores, plywood, sign-off sheets with a green approval stamp, carpenter's pencil graphite. Things in this world move by being pressed on (tape), snapped (chalk line), struck through (redline), stamped (sign-off) and walked (room to room). Sounds: tape tearing, the snap of a chalk line, a stamp landing, a radio click.

## Dials
| | Public site | App screens (Android, iOS, dashboard, extension) |
|---|---|---|
| CRAZINESS | 8 | 3 |
| MOTION | 8 | 3 |
| DENSITY | 4 | 6 |
| ART | 7 | 2 |
| PLAY | 8 | 2 |
| CALM | 7 | 8 |

## Hard constraints
- Stack: `apps/web` (React 19, Vite 7). Public site routes live in the same app beside `/app`. GSAP + ScrollTrigger allowed; Lenis optional.
- Tokens come from `packages/shared/design/tokens.json` and feed web, Android (Compose) and iOS (SwiftUI).
- Every number on the site comes from `eval/` result files. Until then, numbers are shown as clearly marked targets.
- Field accessibility: WCAG 2.2 AA everywhere, Sun mode at 7:1 for text, 48 dp minimum targets, 64 dp primary field actions, Reduce Motion respected.
- AI names used on the site: Firebase AI Logic, Gemini, Gemini Nano, Apple Foundation Models only.
- Performance: Lighthouse mobile 85+, CLS under 0.1, about 150 KB of fonts at most.
- Deadline: hackathon submission within hours. The site is built right after this design phase.

## Sitemap draft (final version in `DESIGN.md`)
| Route | One job |
|---|---|
| `/` | Tell the whole story: zero bars, items keep landing, the cloud catches the false "fixed". Send to the demo. |
| `/how-it-works` | The walk, step by step: point, say, drafted, synced, checked, sent. |
| `/hybrid` | On-device vs cloud and the Smart Router: what runs where and why. |
| `/proof` | The eval numbers, each traced to a results file. |
| `/field` | For inspectors: gloves, sun, dead zones, any glasses. |
| `/pm` | For project managers: the dashboard and the Chrome extension. |
| `/get-started` | For judges: live app link, APK, extension, setup steps. |
| 404 | A designed dead zone: "No signal here." |
