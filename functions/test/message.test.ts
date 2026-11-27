import { describe, expect, it } from 'vitest';
import { buildTradeMessage, dispatchSummary, itemUrl } from '../src/message';

describe('buildTradeMessage', () => {
  const items = [
    { id: 'i2', number: 7, title: 'Outlet cover cracked', room: 'Kitchen', location_detail: 'left of the sink', action: 'Replace the cover plate' },
    { id: 'i1', number: 3, title: 'Switch loose', room: 'Hall', location_detail: null, action: 'Tighten the switch.' },
  ];

  it('builds the heading with the lowercased trade label and plural', () => {
    const m = buildTradeMessage('demo-abc', 'Maple Court', 'electrical', items);
    expect(m.heading).toBe('Maple Court: 2 electrical items');
    expect(buildTradeMessage('p', 'Maple Court', 'doors_hardware', [items[0]]).heading).toBe('Maple Court: 1 doors & hardware item');
  });

  it('orders items by number and writes one block per item', () => {
    const m = buildTradeMessage('demo-abc', 'Maple Court', 'electrical', items);
    expect(m.lines.map((l) => l.number)).toEqual([3, 7]);
    expect(m.lines[0].line).toBe('Hall. Tighten the switch.');
    expect(m.lines[1].line).toBe('Kitchen, left of the sink. Replace the cover plate.');
    expect(m.text).toBe(
      [
        'Maple Court: 2 electrical items',
        '3. Switch loose\nHall. Tighten the switch.\nView item: https://snagproof-hybrid.web.app/items/demo-abc~i1',
        '7. Outlet cover cracked\nKitchen, left of the sink. Replace the cover plate.\nView item: https://snagproof-hybrid.web.app/items/demo-abc~i2',
      ].join('\n\n'),
    );
  });

  it('skips empty location and action lines', () => {
    const m = buildTradeMessage('p', 'X', 'general', [{ id: 'a', number: 1, title: 'Dust on sill' }]);
    expect(m.text).toBe('X: 1 general item\n\n1. Dust on sill\nView item: https://snagproof-hybrid.web.app/items/p~a');
  });

  it('builds the item link with the composite id', () => {
    expect(itemUrl('demo-u1', 'item9')).toBe('https://snagproof-hybrid.web.app/items/demo-u1~item9');
  });
});

describe('dispatchSummary', () => {
  it('names what happened', () => {
    expect(dispatchSummary('outbox', 1, true)).toBe('Copied a link for 1 item');
    expect(dispatchSummary('slack', 3, true)).toBe('Posted 3 items to Slack');
    expect(dispatchSummary('slack', 3, false, 'no_service')).toBe('Slack post failed (no_service); copy the link instead');
  });
});
