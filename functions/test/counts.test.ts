import { describe, expect, it } from 'vitest';
import { countItems } from '../src/counts';
import { diffItem } from '../src/audit';

describe('countItems', () => {
  it('counts an empty project as zeros', () => {
    expect(countItems([])).toEqual({ todo: 0, open: 0, needs_review: 0, signed_off: 0, all: 0 });
  });

  it('treats dispatched as open, closed as signed off, and leaves dismissed items out', () => {
    const c = countItems([
      { status: 'open' },
      { status: 'dispatched' },
      { status: 'needs_review' },
      { status: 'closed' },
      { status: 'closed' },
      { status: 'open', dismissed_at: '2026-11-30T10:00:00Z' },
      {},
    ]);
    expect(c).toEqual({ todo: 4, open: 3, needs_review: 1, signed_off: 2, all: 6 });
  });
});

describe('diffItem', () => {
  it('records creation as one entry', () => {
    expect(diffItem(undefined, { title: 'A', status: 'open' })).toEqual([{ field: 'created', from: null, to: 'open' }]);
  });

  it('records only audited fields that changed', () => {
    const before = { title: 'A', status: 'open', severity: 'minor', updated_at: 1 };
    const after = { title: 'B', status: 'open', severity: 'major', updated_at: 2, review_reason: 'blurry' };
    expect(diffItem(before, after)).toEqual([
      { field: 'title', from: 'A', to: 'B' },
      { field: 'severity', from: 'minor', to: 'major' },
      { field: 'review_reason', from: null, to: 'blurry' },
    ]);
  });

  it('records nothing for an untouched write', () => {
    expect(diffItem({ title: 'A' }, { title: 'A', updated_at: 3 })).toEqual([]);
  });
});
