// Project item counts, as the web app computes them: dismissed items are left out.
export interface ItemCounts {
  todo: number;
  open: number;
  needs_review: number;
  signed_off: number;
  all: number;
}

export interface CountableItem {
  status?: string | null;
  dismissed_at?: unknown;
}

export function countItems(items: Iterable<CountableItem>): ItemCounts {
  const c: ItemCounts = { todo: 0, open: 0, needs_review: 0, signed_off: 0, all: 0 };
  for (const i of items) {
    if (i.dismissed_at) continue;
    c.all += 1;
    const s = i.status ?? 'open';
    if (s === 'open' || s === 'dispatched') c.open += 1;
    else if (s === 'needs_review') c.needs_review += 1;
    else if (s === 'closed') c.signed_off += 1;
  }
  c.todo = c.open + c.needs_review;
  return c;
}
