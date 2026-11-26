import { describe, expect, it } from 'vitest';
import { FingertipTracker, type TipSample } from './pointing';

const tracker = (samples: TipSample[]) => {
  const t = new FingertipTracker({} as never);
  t.samples = samples;
  return t;
};
const still = (from: number, to: number, x = 0.5, y = 0.5, step = 100): TipSample[] => {
  const out: TipSample[] = [];
  for (let t = from; t <= to; t += step) out.push({ t, x: x + ((t / step) % 2) * 0.002, y, pointing: true });
  return out;
};

describe('fingertip holds', () => {
  it('finds a hold of at least 0.4 s and 4 frames', () => {
    const h = tracker(still(1000, 1600)).holdFor(1500, 2500);
    expect(h).not.toBeNull();
    expect(h!.x).toBeCloseTo(0.5, 2);
    expect(h!.end - h!.start).toBeGreaterThanOrEqual(400);
  });

  it('ignores a hand that is moving', () => {
    const moving: TipSample[] = Array.from({ length: 10 }, (_, i) => ({ t: 1000 + i * 100, x: 0.1 + i * 0.08, y: 0.5, pointing: true }));
    expect(tracker(moving).holdFor(1000, 2000)).toBeNull();
  });

  it('ignores a still hand that is not pointing', () => {
    const fist = still(1000, 1800).map((s) => ({ ...s, pointing: false }));
    expect(tracker(fist).holdFor(1000, 2000)).toBeNull();
  });

  it('ignores holds shorter than 0.4 s', () => {
    expect(tracker(still(1000, 1200)).holdFor(1000, 2000)).toBeNull();
  });

  it('takes the longest hold near the sentence', () => {
    const samples = [...still(1000, 1500, 0.2, 0.2), ...still(2500, 3500, 0.8, 0.7)];
    const h = tracker(samples).holdFor(2000, 3000);
    expect(h!.x).toBeCloseTo(0.8, 1);
    expect(h!.y).toBeCloseTo(0.7, 1);
  });

  it('only looks from 2 s before to 1 s after the sentence', () => {
    expect(tracker(still(1000, 1800)).holdFor(6000, 7000)).toBeNull();
  });
});
