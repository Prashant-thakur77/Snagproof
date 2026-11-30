// The AI tasks as the public site explains them. The signal slider runs them through the app's real
// Smart Router (src/ai/router.ts) so visitors see the actual decisions and explanations.
import { InferenceMode } from 'firebase/ai';
import { route, type TaskId } from '../ai/router';
import { RC_DEFAULTS } from '../firebase/rcDefaults';

export type Where = 'device' | 'cloud' | 'queued' | 'rules';

export interface SiteTask {
  id: string;
  name: string;
  what: string;
  /** Where it runs by default with signal. */
  home: 'device' | 'cloud';
  why: string;
  /** Can fall back to hand-written rules when no model can run. */
  rules?: boolean;
  /** On the home page table. */
  core?: boolean;
  /** Why it cannot move to the other side (for the pluck play). */
  stays?: string;
  /** What moving it would cost (when it can move). */
  moveCost?: string;
}

export const TASKS: SiteTask[] = [
  {
    id: 'T1',
    name: 'Label each sentence',
    what: 'Room, defect or “that’s fixed”',
    home: 'device',
    why: 'Runs every few seconds while you talk. A cloud round trip would lag the walk and stop in dead zones.',
    rules: true,
    core: true,
    moveCost: 'Works with signal, but adds a round trip per sentence and stops in a dead zone.',
  },
  {
    id: 'T2',
    name: 'Draft the punch item',
    what: 'Title, trade, room, severity, action',
    home: 'device',
    why: 'The item appears while you are still standing at the flaw, with zero bars.',
    rules: true,
    core: true,
    moveCost: 'Items would stop appearing in basements and stairwells until signal returns.',
  },
  {
    id: 'T3',
    name: 'Photo pre-check',
    what: 'Does the photo match what was said?',
    home: 'device',
    why: 'A free first look offline. It can only flag an item, never clear one.',
    core: true,
    moveCost: 'The cloud check (T4) already covers this; the pre-check exists to flag problems before signal returns.',
  },
  {
    id: 'T6',
    name: 'Match re-walk claims',
    what: '“Item 3 is fixed” → item 3',
    home: 'device',
    why: 'Re-walks happen in the same dead zones. The open-item list stays on the phone.',
    core: true,
    moveCost: 'The open-item list would leave the phone, and re-walks would stall offline.',
  },
  {
    id: 'T4',
    name: 'Verify item against photo',
    what: 'Photo, quote and item agree?',
    home: 'cloud',
    why: 'The trust step needs a strong vision model. Offline, it waits in the queue.',
    core: true,
    stays: 'Needs a full vision model. The on-device check can flag, but only the cloud check can clear an item.',
  },
  {
    id: 'T5',
    name: 'Outline the defect',
    what: 'A box around the flaw, or none',
    home: 'cloud',
    why: 'A wrong outline destroys trust. If the outline fails any check, Snagproof shows no outline, just the pointed-here dot.',
    core: true,
    stays: 'Outlines only come from the cloud check, and only when they pass the gate. No outline beats a wrong one.',
  },
  {
    id: 'T7',
    name: 'Before and after',
    what: 'Is the defect still visible?',
    home: 'cloud',
    why: 'Compares several photos with the strongest model. Sign-off releases money, so it gets the best look.',
    core: true,
    stays: 'Needs several photos at once and the strongest model. The phone model takes one image.',
  },
  {
    id: 'T9',
    name: 'Owner summary',
    what: 'A plain update for the owner',
    home: 'device',
    why: 'Client names and disputes stay on the PM’s laptop. A very long project goes to the cloud.',
    core: true,
    moveCost: 'Client names and disputes would leave the laptop.',
  },
  {
    id: 'T10',
    name: 'Trade message',
    what: 'A short note to each trade',
    home: 'device',
    why: 'Short and private. Without a model it uses a fixed template.',
    rules: true,
    moveCost: 'Fine with signal, but the message text would leave the device for no gain.',
  },
  {
    id: 'T11',
    name: 'Pull items from an email',
    what: 'Chrome extension',
    home: 'device',
    why: 'A PM’s email and spreadsheets are private. Gemini Nano reads them on the laptop.',
    moveCost: 'The PM’s email would be sent to the cloud.',
  },
  {
    id: 'T13',
    name: 'Ask the punch list',
    what: 'Plain-language questions',
    home: 'device',
    why: 'Short and private: the project’s own items go in, an answer comes out, on the laptop when it can.',
    moveCost: 'Every question and the whole list would be sent to the cloud.',
  },
  {
    id: 'T14',
    name: 'Draft a reply',
    what: 'Chrome extension',
    home: 'device',
    why: 'Emails from the GC or owner stay in Chrome. Without a model it writes a safe holding reply.',
    rules: true,
    moveCost: 'The email thread would leave the laptop for no gain.',
  },
  {
    id: 'T12',
    name: 'Whole-walk video sweep',
    what: 'Second pass on imported video',
    home: 'cloud',
    why: 'Video input is cloud-only. Off by default for private sites.',
    stays: 'Video input only runs in the cloud.',
  },
];

export interface RouterState {
  signal: number; // 0..4
  modelReady: boolean;
  privateSite: boolean;
}

export interface Decision {
  where: Where;
  reason: string;
}

/**
 * The slider asks the app's real Smart Router (src/ai/router.ts): the same pure function the Capture page and
 * the Android app's Kotlin port use, with the bundled Remote Config defaults. Nothing here is a copy of the rules.
 */
const NEEDS: Partial<Record<string, { images: number; video?: boolean }>> = {
  T2: { images: 1 },
  T3: { images: 1 },
  T4: { images: 1 },
  T5: { images: 1 },
  T7: { images: 4 },
  T12: { images: 0, video: true },
};
const RC = Object.fromEntries(Object.entries(RC_DEFAULTS).map(([k, v]) => [k, String(v)]));

export function decide(t: SiteTask, s: RouterState, moved = false): Decision {
  const rc = { ...RC };
  if (moved) rc[`route_${t.id}`] = t.home === 'device' ? 'PREFER_IN_CLOUD' : 'PREFER_ON_DEVICE';
  const needs = NEEDS[t.id] ?? { images: 0 };
  const d = route({
    task: t.id as TaskId,
    platform: 'android',
    connectivity: s.signal === 0 ? 'offline' : s.signal === 1 ? 'metered' : 'online',
    batteryPct: 80,
    lowPower: false,
    model: s.modelReady ? 'available' : 'unavailable',
    needs: { images: needs.images, audio: false, video: Boolean(needs.video), tools: false },
    estTokens: 1200 + needs.images * 1000,
    privacyStrict: s.privateSite,
    rc,
  });
  const reason = d.reason === 'DEFAULT' && !moved ? t.why : moved && t.moveCost && d.action === 'call' ? `${d.explain}. ${t.moveCost}` : d.explain;
  if (d.action === 'queue' || d.action === 'skip') return { where: 'queued', reason };
  if (d.action === 'fallback_rules') return { where: 'rules', reason };
  if (d.action === 'chunk' || d.mode === InferenceMode.ONLY_ON_DEVICE) return { where: 'device', reason };
  if (d.mode === InferenceMode.PREFER_ON_DEVICE) return { where: s.modelReady ? 'device' : 'cloud', reason };
  return { where: 'cloud', reason };
}
