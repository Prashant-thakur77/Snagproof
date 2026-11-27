// Field-level diff for the server-trusted audit trail.
export const AUDITED_FIELDS = ['title', 'description', 'action', 'trade', 'room', 'severity', 'status', 'review_reason'] as const;

export interface FieldChange {
  field: string;
  from: unknown;
  to: unknown;
}

function norm(v: unknown): unknown {
  return v === undefined ? null : v;
}

export function diffItem(before: Record<string, unknown> | undefined, after: Record<string, unknown> | undefined): FieldChange[] {
  if (!after) return before ? [{ field: 'deleted', from: null, to: null }] : [];
  if (!before) return [{ field: 'created', from: null, to: norm(after.status) }];
  const out: FieldChange[] = [];
  for (const f of AUDITED_FIELDS) {
    const a = norm(before[f]);
    const b = norm(after[f]);
    if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ field: f, from: a, to: b });
  }
  return out;
}
