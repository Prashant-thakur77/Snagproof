# World board: the punch walk

## Place and people
A finished unit days before handover: primed or painted drywall, bare concrete in the core and basement, plywood protecting new floors, blue painter's tape on every flaw. The inspector or superintendent walks room to room in a hi-vis vest, a phone or camera glasses on, one hand pointing, the other holding a door or a light. The signal drops in stairwells, elevator cores and basements. Later a project manager at a desk turns marks into a list, sends each trade its part, and an owner signs off to release the last payment.

## Visual traditions
1. **Painter's-tape punch marks.** Strips of blue tape on the wall at each flaw, a number or a word in black marker on the tape.
   - A short strip, torn by hand: ragged ends, straight long edges.
   - Stuck on a slight angle (2-6°), never perfectly level.
   - One mark per flaw; the number is written large and fast, single stroke weight.
   - Tape sits over the thing it points at, never far away.
   - Never decorative: every strip means "fix this".
2. **Architectural drawing sets and redlines.** Black linework on white, corrections in red pencil.
   - Thin, even line weights in 2-3 steps (0.25 / 0.5 / 0.7 mm).
   - Red only for change: revision clouds (scalloped loops) around the problem, a delta triangle with the revision number.
   - Title block bottom-right: ruled boxes, small caps labels, sheet number.
   - Dimensions with tick marks and leader lines; text never touches a line.
   - Grids labelled A, B, C / 1, 2, 3 along the edges.
3. **Inspection forms and sign-off sheets.** Ruled tables, checkbox columns, signatures, a rubber stamp.
   - Boxes in a strict grid, one fact per box.
   - Stamp ink: a ring or rectangle border, uneven coverage, slight rotation, date in the middle.
   - Green or blue ink for "approved", red for "rejected".
   - Handwriting only in the fields; everything else printed.
4. **Hi-vis and safety signage.** ANSI/ISO signs, vests, barricade tape.
   - Big plain grotesk or stencil caps, very high contrast.
   - One colour per meaning (yellow caution, red danger, green safe condition, blue mandatory).
   - Diagonal hazard stripes only on edges and barriers.
   - Reflective bands: two horizontal stripes, never decoration inside a field.
5. **Layout marks on concrete (chalk line and spray paint).** The snapped blue chalk line, spray-painted arrows, survey ticks.
   - Long straight lines from edge to edge, slightly powdery.
   - Crosses and ticks where two lines meet; arrows for direction.
   - Short codes sprayed next to marks (EL, PLMB, "HOLD").
   - Never curved; always measured from a reference.
6. **Tools and their packaging.** Tape measures, levels, utility knives, carpenter's pencils.
   - Bright brand colour only where the hand goes (grip, case); the rest metal and black.
   - Printed scales: tick marks every unit, a heavier tick every tenth, numbers in a condensed face.
   - Embossed and stencil logos.
7. **Instrument readouts.** Signal bars, multimeter LCDs, level bubbles.
   - Readout numbers are tabular and large; units small beside them.
   - Bars step in discrete levels, never a smooth gradient.
   - Status by word plus icon on a backlit strip.

## Colour sources
Sampled from photographs of each material (median of the object's pixels; photos, crops and script kept in the git-ignored research folder). Photos were shot in shade or flash, so each colour is listed as sampled, then as a daylight value that keeps the sampled hue and chroma family and corrects only lightness (OKLCH).

| Source | Sampled | OKLCH sampled | Daylight value used |
|---|---|---|---|
| Primed drywall (wall in a fit-out photo) | `#B9B3AC` | 0.770 0.012 72 | `#F6F3EE` ground, `#EAE5E0` inset |
| Concrete (smooth wall) | `#BCB3AA` / `#8D8C87` | 0.772 0.016 68 / 0.639 0.007 97 | `#DFDEDB` queued fill, `#282622` core (dark inset) |
| Carpenter's pencil graphite | `#45423F` | 0.381 0.006 68 | `#1F1C19` text, `#5F5A55` quiet text |
| Blue painter's tape (roll) | `#0C3085` | 0.347 0.148 263 | `#6CB2EC` tape tab fill, `#1A57AD` tape ink |
| Blue pencil / blueprint ink | `#055DA9` | 0.477 0.142 252 | `#D9EAFF` cloud fill, `#1E4798` cloud text |
| Red carpenter's pencil (redline) | `#D23E46` | 0.583 0.184 22 | `#D23E47` redline fill, `#B71824` redline text |
| Hi-vis yellow vest | `#7AAA11` | 0.678 0.172 127 | `#CFF846` on-device fill, `#3B5700` on-device text |
| Hi-vis orange (pencil body / vest) | `#E03B11` | 0.599 0.207 34 | `#FF9044` needs-a-look fill, `#A53E00` text |
| Plywood / kraft | `#AA804D` | 0.630 0.085 71 | `#EBCFAD` rules fill, `#6A4723` rules text |
| Green approval stamp ink | `#018B00` | 0.552 0.188 143 | `#008B00` signed-off stamp, `#036819` text |
| Chalk line blue | not sampled (no usable photo) | approximation | `#37AAE3` (approximation from chalk powder references) |

## Physical actions
1. **Press on tape**: tear a strip and smooth it on with a thumb. → items land with a press and a tiny settle.
2. **Point**: a finger at the flaw. → the fingertip dot, the hover target.
3. **Snap a chalk line**: pull taut, pluck, a straight blue line appears in one instant. → section dividers and the router's "decision line".
4. **Strike through / redline**: a red pencil circling or crossing out. → the false "fixed" catch.
5. **Stamp**: ink, press, lift; ring and date left behind. → sign-off.
6. **Walk room to room**: doors, thresholds, numbered units. → page-to-page transitions and the scroll story.
7. **Peel tape off** when fixed. → closing an item.

## Sounds, words and scripts
Sounds: tape ripping, a chalk line twang, a stamp thud, a radio click, footsteps on plywood. All optional and off by default.
Words people really use: punch list, snag (UK), walk, re-walk, close-out, trade, sub, super, PM, unit 2B, retainage, back-charge, "that's fixed", "needs a look", signed off, dead zone, no bars. English only; Latin script.

## Chosen
- **Art tradition: painter's-tape punch marks on primed drywall, drawn over with redline drawing-set marks** (revision cloud, delta, title block). No other site in this field uses the torn tape strip as its core drawing language: construction sites use photography, SaaS sites use gradients. The tape strip is the literal thing a punch list replaces, so it cannot be moved to another startup.
- **Action: snap the chalk line.** The router's choice between device and cloud is shown as a chalk line snapped between two columns; the visitor plucks it to reroute a task. It is the one gesture on site that is instant, exact and measured, which is what a routing decision is.
