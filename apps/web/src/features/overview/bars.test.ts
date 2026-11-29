import { describe, it, expect } from 'vitest';
import { toBars } from './bars';

describe('toBars', () => {
  const id = (k: string) => k.toUpperCase();
  it('sorts by count, descending, and drops zeros', () => {
    const bars = toBars({ a: 2, b: 5, c: 0, d: 1 }, id);
    expect(bars.map((x) => x.key)).toEqual(['b', 'a', 'd']);
    expect(bars.map((x) => x.label)).toEqual(['B', 'A', 'D']);
  });
  it('scales each bar to the largest', () => {
    const bars = toBars({ a: 10, b: 5 }, id);
    expect(bars[0].pct).toBe(1);
    expect(bars[1].pct).toBe(0.5);
  });
  it('is empty when every count is zero', () => {
    expect(toBars({ a: 0, b: 0 }, id)).toEqual([]);
  });
});
