import { describe, it, expect } from 'vitest';
import { itemsToCsv } from './csv';
import type { ItemOut } from '../../api/types';

const item = (o: Partial<ItemOut>): ItemOut => ({ number: 1, title: 'x', trade: 'drywall', room: 'Kitchen', severity: 'cosmetic', status: 'open', review_reason: null, description: '', action: '', ...o } as ItemOut);

describe('itemsToCsv', () => {
  it('writes a header and one row per item', () => {
    const csv = itemsToCsv([item({ number: 1, title: 'Crack' }), item({ number: 2, title: 'Leak' })]);
    const lines = csv.split('\n');
    expect(lines[0]).toContain('#,Title,Trade,Room,Severity,Status');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain('Crack');
  });
  it('quotes a value that holds a comma or quote', () => {
    const csv = itemsToCsv([item({ title: 'Crack, big', description: 'He said "fix it"' })]);
    expect(csv).toContain('"Crack, big"');
    expect(csv).toContain('"He said ""fix it"""');
  });
  it('maps trade and status to their labels', () => {
    const csv = itemsToCsv([item({ trade: 'electrical', status: 'needs_review' })]);
    expect(csv).toContain('Electrical');
    expect(csv).toContain('Needs a look');
  });
});
