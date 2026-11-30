import { describe, expect, it } from 'vitest';
import { InferenceMode } from 'firebase/ai';
import { route, type RouteInput } from './router';
import { RC_DEFAULTS } from '../firebase/rcDefaults';

const rc = Object.fromEntries(Object.entries(RC_DEFAULTS).map(([k, v]) => [k, String(v)]));

const base: RouteInput = {
  task: 'T2',
  platform: 'web',
  connectivity: 'online',
  batteryPct: 80,
  lowPower: false,
  model: 'available',
  needs: { images: 1, audio: false, video: false, tools: false },
  estTokens: 1500,
  privacyStrict: false,
  rc,
};

describe('Smart Router', () => {
  it('drafts a reply with rules when there is no signal and no on-device model (T14)', () => {
    const d = route({ ...base, task: 'T14', model: 'unavailable', connectivity: 'offline', needs: { images: 0, audio: false, video: false, tools: false }, estTokens: 600 });
    expect(d.action).toBe('fallback_rules');
  });

  it('keeps a reply on the device for a private site (T14)', () => {
    const d = route({ ...base, task: 'T14', privacyStrict: true, needs: { images: 0, audio: false, video: false, tools: false }, estTokens: 600 });
    expect(d).toMatchObject({ action: 'call', mode: InferenceMode.ONLY_ON_DEVICE, reason: 'PRIVATE_SITE' });
  });

  it('holds a private-site question on the device instead of sending it to the cloud (T13)', () => {
    const d = route({ ...base, task: 'T13', privacyStrict: true, model: 'unavailable', needs: { images: 0, audio: false, video: false, tools: false }, estTokens: 1500 });
    expect(d).toMatchObject({ action: 'queue', reason: 'PRIVATE_SITE' });
  });

  it('drafts items on the device first when the model is ready', () => {
    const d = route(base);
    expect(d).toMatchObject({ action: 'call', mode: InferenceMode.PREFER_ON_DEVICE, reason: 'DEFAULT' });
  });

  it('keeps drafting on the device with no signal', () => {
    const d = route({ ...base, connectivity: 'offline' });
    expect(d).toMatchObject({ action: 'call', mode: InferenceMode.ONLY_ON_DEVICE, reason: 'OFFLINE' });
    expect(d.explain).toBe('No signal: running on this device');
  });

  it('queues cloud verification while offline', () => {
    const d = route({ ...base, task: 'T4', connectivity: 'offline' });
    expect(d.action).toBe('queue');
  });

  it('sends cloud verification to the cloud when online', () => {
    expect(route({ ...base, task: 'T4' })).toMatchObject({ action: 'call', mode: InferenceMode.ONLY_IN_CLOUD });
  });

  it('falls back to rules for classification offline without a model', () => {
    const d = route({ ...base, task: 'T1', connectivity: 'offline', model: 'unavailable', needs: { ...base.needs, images: 0 } });
    expect(d.action).toBe('fallback_rules');
  });

  it('routes over-budget prompts to the cloud with a reason', () => {
    const d = route({ ...base, task: 'T9', estTokens: 20000, needs: { ...base.needs, images: 0 } });
    expect(d).toMatchObject({ mode: InferenceMode.PREFER_IN_CLOUD, reason: 'TOO_LONG' });
  });

  it('splits an over-budget summary offline', () => {
    const d = route({ ...base, task: 'T9', estTokens: 20000, connectivity: 'offline', needs: { ...base.needs, images: 0 } });
    expect(d.action).toBe('chunk');
  });

  it('keeps private-site text on the device', () => {
    const d = route({ ...base, task: 'T10', privacyStrict: true, needs: { ...base.needs, images: 0 } });
    expect(d).toMatchObject({ mode: InferenceMode.ONLY_ON_DEVICE, reason: 'PRIVATE_SITE' });
  });

  it('honours the kill switch', () => {
    expect(route({ ...base, rc: { ...rc, kill_T2: 'true' } }).action).toBe('skip');
  });

  it('forces cloud for the A/B run', () => {
    expect(route({ ...base, rc: { ...rc, router_force_cloud: 'true' } }).mode).toBe(InferenceMode.ONLY_IN_CLOUD);
  });

  it('saves battery by preferring the cloud', () => {
    expect(route({ ...base, batteryPct: 9 }).reason).toBe('SAVING_BATTERY');
  });

  it('backs off a busy on-device model', () => {
    const d = route({ ...base, model: 'busy', backoffUntilMs: Date.now() + 10_000 });
    expect(d).toMatchObject({ mode: InferenceMode.PREFER_IN_CLOUD, reason: 'MODEL_BUSY' });
  });

  it('skips an on-device-only check when there is no on-device model', () => {
    expect(route({ ...base, task: 'T3', model: 'unavailable' }).action).toBe('skip');
  });

  it('sends photos to the cloud on iOS', () => {
    expect(route({ ...base, platform: 'ios' }).mode).toBe(InferenceMode.ONLY_IN_CLOUD);
  });

  it('sends photo comparisons to the cloud on Android', () => {
    expect(route({ ...base, platform: 'android', task: 'T3', needs: { ...base.needs, images: 2 } }).mode).toBe(
      InferenceMode.ONLY_IN_CLOUD,
    );
  });
});
