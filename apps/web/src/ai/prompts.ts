// Prompts and response schemas. The same wording ships in the Android app (bundled, so it works offline).
import { Schema } from 'firebase/ai';

export const TRADES = [
  'electrical',
  'plumbing',
  'drywall',
  'painting',
  'carpentry_millwork',
  'doors_hardware',
  'flooring',
  'windows_glazing',
  'hvac',
  'appliances',
  'cleaning',
  'general',
] as const;
export const SEVERITIES = ['cosmetic', 'functional', 'safety'] as const;
export const TURN_KINDS = ['location', 'defect', 'status_update', 'other'] as const;
export const CLAIMS = ['fixed', 'not_fixed', 'unclear'] as const;

export type TradeId = (typeof TRADES)[number];
export type SeverityId = (typeof SEVERITIES)[number];

// ---------- T1: classify one spoken sentence ----------
export const T1_SYSTEM = `You label one sentence from a construction punch walk. An inspector walks a unit, points at defects and says what is wrong.
Return JSON only.
kind: "location" if it only names where the inspector is ("Kitchen.", "Moving into the hallway");
      "defect" if it describes something that needs fixing (it may also name the room);
      "status_update" if it reports on an earlier item ("kitchen knob, fixed", "scuffs still there");
      "other" for anything else (filler, "okay", "next").
room: the room this sentence names, using one of the project rooms when one fits; null if it names none.
continues_previous: true only if this sentence finishes or adds detail to the defect in the previous sentence.
defects: for "defect", one short punch-list description per distinct defect, in the order spoken, using only the inspector's facts (never add quantities or causes); else [].
claimed: for "status_update" only: "fixed", "not_fixed" (still there, not done) or "unclear"; else null.`;

export const T1_EXAMPLES = `Examples:
Sentence: "there is a light bulb missing on the range hood," -> {"kind":"defect","room":null,"continues_previous":false,"defects":["range hood: light bulb missing"],"claimed":null}
Sentence: "living room, the window screen that was not properly placed is now fixed" -> {"kind":"status_update","room":"Living room","continues_previous":false,"defects":[],"claimed":"fixed"}
Sentence: "on the bottom left part" (previous: "the stove top is damaged,") -> {"kind":"defect","room":null,"continues_previous":true,"defects":["stove top damaged, bottom left"],"claimed":null}`;

export function t1Prompt(p: { rewalk: boolean; rooms: string[]; room: string | null; prev: string | null; text: string }) {
  return `${T1_SYSTEM}

${T1_EXAMPLES}

Walk: ${p.rewalk ? 're-walk' : 'first walk'}. Project rooms: ${p.rooms.join(', ') || 'not listed'}. Current room: ${p.room ?? 'unknown'}.
Previous sentence: "${p.prev ?? 'none'}"
Sentence: "${p.text}"`;
}

export const TurnLabelSchema = Schema.object({
  properties: {
    kind: Schema.enumString({ enum: [...TURN_KINDS] }),
    room: Schema.string({ nullable: true }),
    continues_previous: Schema.boolean(),
    defects: Schema.array({ items: Schema.string() }),
    claimed: Schema.enumString({ enum: [...CLAIMS], nullable: true }),
  },
});

export interface TurnLabel {
  kind: (typeof TURN_KINDS)[number];
  room: string | null;
  continues_previous: boolean;
  defects: string[];
  claimed: (typeof CLAIMS)[number] | null;
}

// ---------- T2: draft the punch item ----------
export const T2_SYSTEM = `You write one construction punch-list item from a walk-through. Return JSON only.
State only what the inspector said and (when given) what the photo shows. Never invent quantities, sizes, brands or causes.
title: punch-list style, at most 60 characters.
description: 1-2 plain sentences: the problem and where it is. No filler ("uh", "so"). Never mention the photo or video.
location_detail: where in the room in a few words, or null.
action: imperative, at most 80 characters: what the trade must do.
trade: exactly one of: ${TRADES.join(', ')}.
  Marks, scuffs, nicks, holes or screws left in walls and ceilings -> painting. Spills, stains and smudges on counters, mirrors, glass or appliances -> cleaning. Missing or loose fixtures -> the trade that installs them.
severity: "safety" if it could hurt someone (exposed wiring, trip hazard, broken glass, missing smoke alarm), "functional" if something doesn't work as it should, else "cosmetic".
room: one of the project rooms, or null.
confidence: 0 to 1: how sure you are the item matches the words and the photo.`;

export const T2_EXAMPLES = `Examples:
Said: "there is a light bulb missing on the range hood," Room: Kitchen ->
{"title":"Range hood light bulb missing","description":"The light on the range hood has no bulb.","location_detail":"range hood","action":"Install a bulb in the range hood light and test it","trade":"electrical","severity":"functional","room":"Kitchen","confidence":0.9}
Said: "there is a knob missing on the on the cabinet." Room: Bathroom ->
{"title":"Cabinet knob missing","description":"A cabinet door in the bathroom is missing its knob.","location_detail":"bathroom cabinet","action":"Install a matching knob","trade":"carpentry_millwork","severity":"cosmetic","room":"Bathroom","confidence":0.85}
Said: "The the wall has pencil marks and screws so it needs to be repainted" Room: Living room ->
{"title":"Pencil marks and screws in wall","description":"The living room wall has pencil marks and screws left in it.","location_detail":"living room wall","action":"Remove the screws, patch and repaint the wall","trade":"painting","severity":"cosmetic","room":"Living room","confidence":0.85}`;

export function t2Prompt(p: { quote: string; defect: string; room: string | null; rooms: string[]; pointed: boolean; hasPhoto: boolean }) {
  const photoLine = !p.hasPhoto
    ? 'No photo is attached.'
    : p.pointed
      ? 'The photo is the clearest frame; a blue dot marks where the finger pointed.'
      : 'The photo is the clearest frame while the inspector spoke; nobody pointed.';
  return `${T2_SYSTEM}

${T2_EXAMPLES}

The inspector said: "${p.quote}"
Defect noted: ${p.defect}
Room: ${p.room ?? 'not said'}. Project rooms: ${p.rooms.join(', ')}.
${photoLine}`;
}

export const ItemDraftSchema = Schema.object({
  properties: {
    title: Schema.string(),
    description: Schema.string(),
    location_detail: Schema.string({ nullable: true }),
    action: Schema.string(),
    trade: Schema.enumString({ enum: [...TRADES] }),
    severity: Schema.enumString({ enum: [...SEVERITIES] }),
    room: Schema.string({ nullable: true }),
    confidence: Schema.number(),
  },
});

export interface ItemDraft {
  title: string;
  description: string;
  location_detail: string | null;
  action: string;
  trade: TradeId;
  severity: SeverityId;
  room: string | null;
  confidence: number;
}

// ---------- T3: on-device photo pre-check (can only flag) ----------
export function t3Prompt(p: { title: string; description: string; pointed: boolean }) {
  return `You check one punch-list item against its photo. Return JSON only.
frame_shows_defect: false if the photo does not show the described defect (wrong spot, hidden, blurry, too far).
issue: if false, one short plain sentence a project manager understands; else null.

Item: ${p.title}. ${p.description}
${p.pointed ? 'The blue dot marks where the inspector pointed.' : 'Nobody pointed.'}`;
}

export const PrecheckSchema = Schema.object({
  properties: {
    frame_shows_defect: Schema.boolean(),
    issue: Schema.string({ nullable: true }),
  },
});
export interface Precheck {
  frame_shows_defect: boolean;
  issue: string | null;
}

// ---------- T4: cloud verify ----------
export const T4_SYSTEM = `You check construction punch-list items before they are sent to a trade.
You get the inspector's original words, the item as written, and its evidence photo: a blue dot marks where the inspector's finger pointed (when they pointed).
Decide whether the title, description and action match BOTH what the inspector said AND what the photo shows.
- consistent: true only if nothing in the item contradicts the words or the photo, and nothing is invented (quantities, sizes, causes, extra defects).
- frame_shows_defect: false if the photo does not show the defect described (wrong spot, hidden, blurry).
- issues: short, plain words a project manager understands (for example "The photo shows a wall, not a cabinet").
- suggested_fix: a corrected title or action if that would fix it, else null.
Keep rationale to one short sentence.`;

export function t4Prompt(p: { quote: string; item: Pick<ItemDraft, 'title' | 'description' | 'action' | 'trade' | 'room' | 'location_detail' | 'severity'>; pointed: boolean }) {
  return `${T4_SYSTEM}

The inspector said: "${p.quote}"
The item as written: ${JSON.stringify(p.item)}
Photo 1 is the evidence frame ${p.pointed ? '(blue dot = where the finger pointed).' : '(nobody pointed; no dot).'}`;
}

export const ItemCheckSchema = Schema.object({
  properties: {
    consistent: Schema.boolean(),
    frame_shows_defect: Schema.boolean(),
    issues: Schema.array({ items: Schema.string() }),
    suggested_fix: Schema.string({ nullable: true }),
    rationale: Schema.string(),
  },
});
export interface ItemCheck {
  consistent: boolean;
  frame_shows_defect: boolean;
  issues: string[];
  suggested_fix: string | null;
  rationale: string;
}

// ---------- T9: PM summary ----------
export function t9Prompt(p: { project: string; asOf: string; counts: string; safety: string[]; lines: string[] }) {
  return `You write a short, factual punch-list update for a construction project manager to send to the owner.
Use only the data given. No promises, no blame, no dates that aren't in the data. Plain sentences.
headline: one sentence with the counts. paragraphs: at most 3, by priority (safety first). risks: items that block sign-off or were marked fixed but are still visible.

Project: ${p.project}. As of ${p.asOf}.
Counts: ${p.counts}. Safety items: ${p.safety.join('; ') || 'none'}.
Items:
${p.lines.join('\n')}`;
}
/** Plain-text owner update for streaming: a headline line, then up to three short paragraphs, then risks. */
export function t9StreamPrompt(p: Parameters<typeof t9Prompt>[0]) {
  return `${t9Prompt(p)}

Write it as plain text, not JSON: the headline on the first line, then up to three short paragraphs, then a line starting "Risks:" if there are any.`;
}

export const SummarySchema = Schema.object({
  properties: {
    headline: Schema.string(),
    paragraphs: Schema.array({ items: Schema.string() }),
    risks: Schema.array({ items: Schema.string() }),
  },
});
export interface Summary {
  headline: string;
  paragraphs: string[];
  risks: string[];
}

// ---------- T10: trade message intro ----------
export function t10Prompt(p: { tradeLabel: string; company: string; project: string; count: number; safety: number; sender: string }) {
  return `Write a short, polite message to a construction trade about their punch items. 2-3 sentences. No list (the items follow automatically). Mention the count, any safety items first, and that each item has a photo and video link.

Trade: ${p.tradeLabel}, company ${p.company}. Project ${p.project}. Items: ${p.count}, safety: ${p.safety}. Sender: ${p.sender}.`;
}
export const TradeMessageSchema = Schema.object({
  properties: { subject: Schema.string(), intro: Schema.string() },
});
export interface TradeMessage {
  subject: string;
  intro: string;
}

// ---------- T11: extract punch items from text ----------
export function t11Prompt(p: { rooms: string[]; text: string }) {
  return `Find construction punch-list items in the text. Return JSON only. One entry per distinct defect. Use the text's facts only.
trade: one of ${TRADES.join(', ')} or null. severity: cosmetic, functional, safety or null.

Project rooms: ${p.rooms.join(', ')}. Text:
"""${p.text}"""`;
}
export const ExtractedItemsSchema = Schema.object({
  properties: {
    items: Schema.array({
      items: Schema.object({
        properties: {
          title: Schema.string(),
          room: Schema.string({ nullable: true }),
          trade: Schema.enumString({ enum: [...TRADES], nullable: true }),
          severity: Schema.enumString({ enum: [...SEVERITIES], nullable: true }),
          quote: Schema.string(),
        },
      }),
    }),
  },
});
export interface ExtractedItems {
  items: { title: string; room: string | null; trade: TradeId | null; severity: SeverityId | null; quote: string }[];
}

// ---------- keyword rules: the no-model fallback for T1 ----------
const STATUS_FIXED = /\b(fixed|done|repaired|replaced|good now|looks good|complete[d]?|resolved)\b/i;
const STATUS_NOT = /\b(still|not fixed|not done|remains|again|same as before)\b/i;
const DEFECT_WORDS =
  /\b(missing|loose|crooked|scuff\w*|crack\w*|chip\w*|stain\w*|smudge\w*|broken|damaged|gap|debris|dirty|drip\w*|won't|doesn't|not working|out|needs?|ding\w*|dent\w*|splatter\w*|twist\w*|tighten\w*|nick\w*|marks?|mold\w*|spill\w*|leak\w*|holes?|exposed|scratch\w*|peel\w*|uneven|not attached|not placed|not properly|bent|stuck|sticks?|burnt?|rust\w*)\b/i;

export function classifyByRules(text: string, rooms: string[], rewalk: boolean): TurnLabel {
  const lower = text.toLowerCase();
  const room = rooms.find((r) => lower.includes(r.toLowerCase())) ?? null;
  if (rewalk && (STATUS_FIXED.test(text) || STATUS_NOT.test(text))) {
    return {
      kind: 'status_update',
      room,
      continues_previous: false,
      defects: [],
      claimed: STATUS_NOT.test(text) ? 'not_fixed' : 'fixed',
    };
  }
  if (DEFECT_WORDS.test(text)) {
    return { kind: 'defect', room, continues_previous: false, defects: [text.replace(/[,.]+$/, '').trim()], claimed: null };
  }
  if (room && text.split(/\s+/).length <= 4) {
    return { kind: 'location', room, continues_previous: false, defects: [], claimed: null };
  }
  return { kind: 'other', room, continues_previous: false, defects: [], claimed: null };
}

// ---------- rules draft: the no-model fallback for T2 (keywords -> trade and severity) ----------
const TRADE_RULES: [RegExp, TradeId][] = [
  [/\b(outlet|switch|receptacle|light|bulb|fixture|wiring|wire|breaker|gfci|smoke|fire alarm|alarm|detector)\b/i, 'electrical'],
  [/\b(faucet|tap|toilet|drain|pipe|leak\w*|shower head|p-trap|valve|sink)\b/i, 'plumbing'],
  [/\b(stain\w*|smudge\w*|spill\w*|dirty|debris|dust|sawdust|toothpaste|mold\w*|residue|clean\w*)\b/i, 'cleaning'],
  [/\b(stove|oven|range|hood|dishwasher|fridge|refrigerator|washer|dryer|microwave|appliance|detergent)\b/i, 'appliances'],
  [/\b(cabinet|knob|drawer|shelf|trim|baseboard|casing|countertop|counter)\b/i, 'carpentry_millwork'],
  [/\b(door|hinge|handle|lock|latch|strike|deadbolt)\b/i, 'doors_hardware'],
  [/\b(window|screen|glass|pane|sash|sill)\b/i, 'windows_glazing'],
  [/\b(floor\w*|tile|grout|carpet|threshold)\b/i, 'flooring'],
  [/\b(vent|register|grille|thermostat|hvac|duct)\b/i, 'hvac'],
  [/\b(drywall|nail pop|gwb)\b/i, 'drywall'],
  [/\b(paint\w*|marks?|nick\w*|scuff\w*|scratch\w*|wall|ceiling|touch-up|pencil)\b/i, 'painting'],
];
const SAFETY = /\b(exposed|wiring|smoke|fire alarm|alarm|detector|trip|broken glass|sharp|gas|sparks?|shock|loose outlet|outlet cover)\b/i;
const FUNCTIONAL = /\b(not working|doesn't|won't|missing|loose|leak\w*|stuck|sticks?|bulb|out|screen|not attached|damaged|broken)\b/i;

export function draftByRules(quote: string, defect: string, room: string | null): ItemDraft {
  const text = `${defect} ${quote}`;
  const trade = TRADE_RULES.find(([re]) => re.test(text))?.[1] ?? 'general';
  const severity: SeverityId = SAFETY.test(text) ? 'safety' : FUNCTIONAL.test(text) ? 'functional' : 'cosmetic';
  const clean = defect.replace(/^(there is|there are|the|this|and)\s+/i, '').replace(/[,.]+$/, '').trim();
  return {
    title: (clean.charAt(0).toUpperCase() + clean.slice(1)).slice(0, 60),
    description: quote,
    location_detail: null,
    action: 'Review and fix',
    trade,
    severity,
    room,
    confidence: 0.3,
  };
}

// ---------- T6: re-walk, match a sentence to one open item (on-device first) ----------
export function t6Prompt(p: { quote: string; room: string | null; items: { number: number; title: string; room: string | null; location_detail: string | null }[] }) {
  return `You match what an inspector says on a re-walk to one open punch-list item. Return JSON only.
Return the number of the one open item the words are about, or null if none fits (a new defect, or chatter).
The words and the room decide. If the words clearly name one item, return it.
claimed: "fixed" if they say it is fixed, done or good; "not_fixed" if still there, not done, or they describe the defect again; "unclear" otherwise.
confidence is between 0 and 1.

The inspector said on the re-walk: "${p.quote}"
Room in effect: ${p.room ?? 'not said'}.
Open items: ${JSON.stringify(p.items.slice(0, 25))}`;
}
export const StatusMatchSchema = Schema.object({
  properties: {
    item_number: Schema.integer({ nullable: true }),
    claimed: Schema.enumString({ enum: [...CLAIMS] }),
    confidence: Schema.number(),
  },
});
export interface StatusMatch {
  item_number: number | null;
  claimed: (typeof CLAIMS)[number];
  confidence: number;
}

// ---------- T7: before/after, is the problem still there? (cloud) ----------
const LOOK_ANSWERS = `Answer about the PROBLEM, not about whether the object is still in the picture: a fixed "missing" item is now in place, a fixed "loose" or "crooked" item is now tight and straight, a fixed mark, stain or residue is gone, fixed damage looks repaired. "yes": the problem is still there. "no": it has been fixed. "unclear": the re-walk photo doesn't show it well enough. Keep note and rationale short and plain.`;

export function t7Prompt(p: { title: string; description: string }) {
  return `You check whether a construction defect was fixed, by comparing photos of the same spot from two walks.
Photo 1 is from the first walk. Photo 2 is from the re-walk, after the trade said it was fixed.
${LOOK_ANSWERS}

The problem: ${p.title}. ${p.description}`;
}
export const FixCheckSchema = Schema.object({
  properties: {
    defect_still_present: Schema.enumString({ enum: ['yes', 'no', 'unclear'] }),
    note: Schema.string(),
    rationale: Schema.string(),
  },
});
export interface FixCheck {
  defect_still_present: 'yes' | 'no' | 'unclear';
  note: string;
  rationale: string;
}

// ---------- T8: independent second look before an automatic sign-off (cloud) ----------
export function t8Prompt(p: { title: string; description: string }) {
  return `You double-check a construction punch item that was reported fixed.
Photo 1 is the same spot on the first walk; photo 2 is the re-walk.
Question: does the re-walk photo clearly show the problem FIXED, the way a fixed version of it looks (the missing part now in place, the loose or crooked part now straight and tight, the mark or stain gone, the damage repaired)? "yes": clearly fixed. "no": the problem is still there. "unclear": the re-walk photo doesn't show it well enough to be sure. Keep the note short and plain.

The problem that was reported: ${p.title}. ${p.description}`;
}
export const FixConfirmSchema = Schema.object({
  properties: { shows_fixed: Schema.enumString({ enum: ['yes', 'no', 'unclear'] }), note: Schema.string() },
});
export interface FixConfirm {
  shows_fixed: 'yes' | 'no' | 'unclear';
  note: string;
}

export const REVIEW_FALSE_FIX = 'Marked fixed on the re-walk, but the defect is still visible.';

/** The closure decision table (said x camera x confirmation). */
export function decideClosure(said: 'fixed' | 'not_fixed' | 'unclear', look: 'yes' | 'no' | 'unclear' | null, confirm: 'yes' | 'no' | 'unclear' | null) {
  if (said === 'fixed' && look === 'no' && confirm === 'yes') return { decision: 'signed_off' as const, status: 'closed' as const, note: 'Signed off: the photo shows it fixed, confirmed by a second check.' };
  if (said === 'fixed' && look === 'no') return { decision: 'needs_review' as const, status: 'needs_review' as const, note: 'Fix not confirmed by a second check.' };
  if (said === 'fixed' && look === 'yes') return { decision: 'needs_review' as const, status: 'needs_review' as const, note: REVIEW_FALSE_FIX };
  if (said === 'fixed') return { decision: 'needs_review' as const, status: 'needs_review' as const, note: 'Said fixed, but the photo doesn’t show it clearly.' };
  if (said === 'unclear' && look === 'no') return { decision: 'needs_review' as const, status: 'needs_review' as const, note: 'Looks fixed, but the inspector didn’t say so.' };
  return { decision: 'still_open' as const, status: 'open' as const, note: 'Still open after the re-walk.' };
}

// T12 — whole-walk video sweep. Frames are sampled in order from a walkthrough video (smart glasses,
// a helmet cam or a phone). The cloud vision model lists the defects a punch list should capture and,
// for each, the frame it is clearest in. This is cloud-only: video-scale input never runs on-device.
export const SweepFindingSchema = Schema.object({
  properties: {
    title: Schema.string(),
    room: Schema.string({ nullable: true }),
    trade: Schema.enumString({ enum: [...TRADES] }),
    severity: Schema.enumString({ enum: [...SEVERITIES] }),
    frame: Schema.integer(),
  },
});
export const SweepSchema = Schema.object({
  properties: {
    findings: Schema.array({ items: SweepFindingSchema }),
  },
});

export interface SweepFinding {
  title: string;
  room: string | null;
  trade: TradeId;
  severity: SeverityId;
  frame: number;
}
export interface SweepResult {
  findings: SweepFinding[];
}

export function t12SweepPrompt({ count }: { count: number }): string {
  return `You are reviewing a building walkthrough. The ${count} images are frames sampled in order from one walk video (frame 1 is first). Find the construction defects a punch list should record: cracks, leaks, stains, damage, missing or broken fixtures, poor finishes, safety problems. List each real, visible defect once.
For each: a short title ("Crack above the outlet"), the room if you can tell (else null), exactly one trade of ${TRADES.join(', ')}, a severity of ${SEVERITIES.join(', ')} (safety for anything hazardous, functional if it stops something working, else cosmetic), and "frame" = the frame number (1-${count}) where it is clearest.
Only report what you can actually see. If a frame is blurry or shows nothing wrong, skip it. Return at most 12 findings.`;
}

// T13 — ask the punch list in plain language. The project's items go in; the hybrid model answers in a
// sentence or two, grounded in that list, and names the items it means. Short and private, so it prefers
// the device. The app matches the returned numbers back to real items; nothing is invented on screen.
export const AskSchema = Schema.object({
  properties: {
    answer: Schema.string(),
    item_numbers: Schema.array({ items: Schema.integer() }),
  },
});
export interface AskResult {
  answer: string;
  item_numbers: number[];
}
export function askPrompt({ question, items }: { question: string; items: string[] }): string {
  return `You are answering a question about one construction project's punch list. Here are its items, one per line, as "#number | title | trade | room | severity | status":
${items.join('\n')}

Question: ${question}

Answer in 1-3 short sentences, using only the items above — never invent an item. Put the numbers of the items your answer refers to in item_numbers (empty if none match). If the question isn't about this list, say so briefly and return no numbers.`;
}
