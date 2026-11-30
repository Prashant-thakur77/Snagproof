// Smart Router: picks where each AI task runs. Same decision table as the Android app.
// First matching rule wins; every decision carries a reason code and a sentence for the UI.
import { InferenceMode } from 'firebase/ai';

export type TaskId = 'T0b' | 'T1' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'T8' | 'T9' | 'T10' | 'T11' | 'T12' | 'T13' | 'T14';
export type Connectivity = 'offline' | 'metered' | 'online';
export type ModelStatus = 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'busy' | 'evicted';
export type Mode = (typeof InferenceMode)[keyof typeof InferenceMode];
export type Platform = 'web' | 'extension' | 'android' | 'ios';

export interface RouteInput {
  task: TaskId;
  platform: Platform;
  connectivity: Connectivity;
  batteryPct: number;
  lowPower: boolean;
  model: ModelStatus;
  needs: { images: number; audio: boolean; video: boolean; tools: boolean };
  estTokens: number;
  privacyStrict: boolean;
  rc: Record<string, string>;
  nowMs?: number;
  backoffUntilMs?: number;
}

export type RouteAction = 'call' | 'queue' | 'skip' | 'fallback_rules' | 'chunk';
export type ReasonCode =
  | 'KILLED'
  | 'FORCED_CLOUD'
  | 'FORCED_ON_DEVICE'
  | 'NEEDS_CLOUD_INPUT'
  | 'TOO_LONG'
  | 'PRIVATE_SITE'
  | 'MODEL_BUSY'
  | 'OFFLINE'
  | 'SAVING_BATTERY'
  | 'DEFAULT';

export interface RouteDecision {
  action: RouteAction;
  mode?: Mode;
  reason: ReasonCode;
  explain: string;
}

/** Tasks whose input stays private on a privacy-strict site. */
const PRIVATE_TASKS: TaskId[] = ['T1', 'T2', 'T6', 'T9', 'T10', 'T11', 'T13', 'T14'];
/** Tasks that may fall back to deterministic rules when no model can run. */
const RULE_TASKS: TaskId[] = ['T1', 'T10', 'T14'];
/** Tasks that can be split into smaller on-device calls. */
const CHUNK_TASKS: TaskId[] = ['T9', 'T11'];

export const TOKEN_BUDGET: Record<Platform, number> = { web: 8500, extension: 8500, android: 3600, ios: 3700 };

function budget(input: RouteInput): number {
  const key = input.platform === 'extension' ? 'token_budget_web' : `token_budget_${input.platform}`;
  const n = Number(input.rc[key]);
  return Number.isFinite(n) && n > 0 ? n : TOKEN_BUDGET[input.platform];
}

function rcMode(input: RouteInput): Mode {
  const v = (input.rc[`route_${input.task}`] ?? '').toUpperCase();
  switch (v) {
    case 'ONLY_ON_DEVICE':
      return InferenceMode.ONLY_ON_DEVICE;
    case 'ONLY_IN_CLOUD':
      return InferenceMode.ONLY_IN_CLOUD;
    case 'PREFER_IN_CLOUD':
      return InferenceMode.PREFER_IN_CLOUD;
    default:
      return InferenceMode.PREFER_ON_DEVICE;
  }
}

const isTrue = (v: string | undefined) => v === 'true' || v === '1';
const modelReady = (m: ModelStatus) => m === 'available';

/** Input the on-device model can't take on this platform (audio, video, several photos, tools; any photo on iOS). */
function needsCloudInput(input: RouteInput): string | null {
  const { needs, platform } = input;
  if (needs.audio) return 'Needs the cloud: audio input';
  if (needs.video) return 'Needs the cloud: video input';
  if (platform === 'ios' && needs.images > 0) return 'Needs the cloud: photo check';
  if ((platform === 'android' || platform === 'ios') && needs.images > 1) return 'Needs the cloud: photo comparison';
  if (needs.tools && platform !== 'ios') return 'Needs the cloud: tool use';
  return null;
}

export function route(input: RouteInput): RouteDecision {
  const offline = input.connectivity === 'offline';
  const now = input.nowMs ?? Date.now();

  // 1. Kill switch.
  if (isTrue(input.rc[`kill_${input.task}`])) {
    return { action: 'skip', reason: 'KILLED', explain: 'Turned off by your admin' };
  }

  // 2. A/B switches.
  if (isTrue(input.rc.router_force_cloud)) {
    return offline
      ? { action: 'queue', reason: 'FORCED_CLOUD', explain: 'Cloud-only test: waiting for signal' }
      : { action: 'call', mode: InferenceMode.ONLY_IN_CLOUD, reason: 'FORCED_CLOUD', explain: 'Cloud-only test mode' };
  }
  if (isTrue(input.rc.router_force_on_device)) {
    return modelReady(input.model)
      ? { action: 'call', mode: InferenceMode.ONLY_ON_DEVICE, reason: 'FORCED_ON_DEVICE', explain: 'On-device-only test mode' }
      : { action: RULE_TASKS.includes(input.task) ? 'fallback_rules' : 'skip', reason: 'FORCED_ON_DEVICE', explain: 'On-device-only test: model not ready' };
  }

  // 3. Input the on-device model can't take, or a task that is cloud-only by design.
  const cloudInput = needsCloudInput(input);
  const configured = rcMode(input);
  if (cloudInput || configured === InferenceMode.ONLY_IN_CLOUD) {
    const explain = cloudInput ?? 'Needs a bigger model: runs in the cloud';
    return offline
      ? { action: 'queue', reason: 'NEEDS_CLOUD_INPUT', explain: `${explain}. Waiting for signal` }
      : { action: 'call', mode: InferenceMode.ONLY_IN_CLOUD, reason: 'NEEDS_CLOUD_INPUT', explain };
  }

  // 4. Too long for the on-device context window.
  if (input.estTokens > budget(input)) {
    if (offline) {
      return CHUNK_TASKS.includes(input.task)
        ? { action: 'chunk', mode: InferenceMode.ONLY_ON_DEVICE, reason: 'TOO_LONG', explain: 'Too long for one on-device call: split into parts' }
        : { action: 'queue', reason: 'TOO_LONG', explain: 'Too long for on-device. Waiting for signal' };
    }
    return { action: 'call', mode: InferenceMode.PREFER_IN_CLOUD, reason: 'TOO_LONG', explain: 'Too long for on-device: sent to the cloud' };
  }

  // 5. Private site: keep the words on this device.
  if (input.privacyStrict && PRIVATE_TASKS.includes(input.task)) {
    if (modelReady(input.model)) {
      return { action: 'call', mode: InferenceMode.ONLY_ON_DEVICE, reason: 'PRIVATE_SITE', explain: 'Private site: kept on this device' };
    }
    return RULE_TASKS.includes(input.task)
      ? { action: 'fallback_rules', reason: 'PRIVATE_SITE', explain: 'Private site: drafted with rules until the on-device model is ready' }
      : { action: 'queue', reason: 'PRIVATE_SITE', explain: 'Private site: waiting for the on-device model' };
  }

  // 6. On-device model busy (quota) and still backing off.
  if (input.model === 'busy' && (input.backoffUntilMs ?? 0) > now) {
    return offline
      ? { action: 'queue', reason: 'MODEL_BUSY', explain: 'On-device model is busy. Waiting' }
      : { action: 'call', mode: InferenceMode.PREFER_IN_CLOUD, reason: 'MODEL_BUSY', explain: 'On-device model is busy: sent to the cloud' };
  }

  // 7. No signal.
  if (offline) {
    if (modelReady(input.model)) {
      return { action: 'call', mode: InferenceMode.ONLY_ON_DEVICE, reason: 'OFFLINE', explain: 'No signal: running on this device' };
    }
    return RULE_TASKS.includes(input.task)
      ? { action: 'fallback_rules', reason: 'OFFLINE', explain: 'No signal and no on-device model: drafted with rules' }
      : { action: 'queue', reason: 'OFFLINE', explain: 'No signal: waiting to run' };
  }

  // 8. Low battery: let the cloud do the work.
  const floor = Number(input.rc.router_battery_floor_pct ?? 15);
  if (input.lowPower || input.batteryPct < floor) {
    return { action: 'call', mode: InferenceMode.PREFER_IN_CLOUD, reason: 'SAVING_BATTERY', explain: 'Saving battery: sent to the cloud' };
  }

  // 9. Remote Config default for this task. An on-device-only task with no on-device model is skipped.
  if (configured === InferenceMode.ONLY_ON_DEVICE && !modelReady(input.model)) {
    return { action: RULE_TASKS.includes(input.task) ? 'fallback_rules' : 'skip', reason: 'DEFAULT', explain: 'Runs only on the device, and this device has no on-device model' };
  }
  const explain =
    configured === InferenceMode.ONLY_ON_DEVICE || configured === InferenceMode.PREFER_ON_DEVICE
      ? modelReady(input.model)
        ? 'Runs on this device first'
        : 'On-device model not ready: the cloud steps in'
      : 'Runs in the cloud first';
  return { action: 'call', mode: configured, reason: 'DEFAULT', explain };
}

/** Rough token estimate used for routing: 4 characters per token, plus a fixed cost per image. */
export function estimateTokens(text: string, images = 0, perImage = 1200): number {
  return Math.ceil(text.length / 4) + images * perImage;
}
