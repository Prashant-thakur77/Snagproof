// Turn a facet record (trade → count, room → count) into sorted bar data. Pure, so it can be tested.
export interface Bar {
  key: string;
  label: string;
  value: number;
  pct: number; // 0..1 of the largest bar
}

export function toBars(record: Record<string, number>, label: (k: string) => string): Bar[] {
  const entries = Object.entries(record).filter(([, v]) => v > 0);
  const max = entries.reduce((m, [, v]) => Math.max(m, v), 0) || 1;
  return entries
    .sort((a, b) => b[1] - a[1])
    .map(([key, value]) => ({ key, label: label(key), value, pct: value / max }));
}
