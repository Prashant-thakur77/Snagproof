import { describe, it, expect } from 'vitest';
import { matchItems } from './ask';
import type { ItemOut } from '../../api/types';

const item = (number: number): ItemOut => ({ number, title: `Item ${number}` } as ItemOut);

describe('matchItems', () => {
  const items = [item(1), item(2), item(3), item(5)];
  it('keeps only the named items, in the list order', () => {
    expect(matchItems([5, 2], items).map((i) => i.number)).toEqual([2, 5]);
  });
  it('ignores numbers that are not real items', () => {
    expect(matchItems([2, 99], items).map((i) => i.number)).toEqual([2]);
  });
  it('returns nothing for an empty match', () => {
    expect(matchItems([], items)).toEqual([]);
  });
});
