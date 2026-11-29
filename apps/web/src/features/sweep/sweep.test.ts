import { describe, it, expect } from 'vitest';
import { isDuplicate, mapFindings } from './sweep';
import type { SweepFinding } from '../../ai/prompts';

const f = (title: string, frame: number): SweepFinding => ({ title, room: null, trade: 'drywall', severity: 'cosmetic', frame });

describe('isDuplicate', () => {
  it('matches an item already on the list by its key words', () => {
    expect(isDuplicate('Crack above the outlet', ['Crack above outlet'])).toBe(true);
    expect(isDuplicate('Outlet cover cracked', ['Cracked outlet cover plate'])).toBe(true);
  });
  it('does not match an unrelated item', () => {
    expect(isDuplicate('Water stain on the ceiling', ['Scuff on the door'])).toBe(false);
  });
  it('is false when there is nothing to compare', () => {
    expect(isDuplicate('Crack', [])).toBe(false);
    expect(isDuplicate('', ['anything'])).toBe(false);
  });
});

describe('mapFindings', () => {
  const frames = [
    { t: 0.5, dataUrl: 'a' },
    { t: 2.0, dataUrl: 'b' },
    { t: 3.5, dataUrl: 'c' },
  ];
  it('attaches each finding to the frame it names, with its timestamp and thumbnail', () => {
    const out = mapFindings([f('Crack', 2)], frames, []);
    expect(out[0].t).toBe(2.0);
    expect(out[0].thumb).toBe('b');
    expect(out[0].duplicate).toBe(false);
  });
  it('clamps an out-of-range frame number to a real frame', () => {
    expect(mapFindings([f('x', 99)], frames, [])[0].t).toBe(3.5);
    expect(mapFindings([f('x', 0)], frames, [])[0].t).toBe(0.5);
  });
  it('flags a finding that is already on the punch list', () => {
    expect(mapFindings([f('Crack above the outlet', 1)], frames, ['Crack above outlet'])[0].duplicate).toBe(true);
  });
});
