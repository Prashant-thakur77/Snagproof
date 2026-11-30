// Item detail: which actions an item offers, and the plain words for its facts.
// DESIGN.md "Item detail → Bottom bar": one primary action by status, plus a More sheet.
import {
  SEVERITY_LABEL,
  STATUS_LABEL,
  TRADE_LABEL,
  type Grounding,
  type HistoryEntryOut,
  type ItemOut,
  type ItemStatus,
  type Provider,
  type TradeContactOut,
} from '../../api/types';

export type PrimaryKind = 'sign_off' | 'approve_send' | 'reopen';
export type MoreKind = 'send' | 'mark_needs_look' | 'edit' | 'share' | 'dismiss';

export interface ActionSpec<K extends string> {
  kind: K;
  label: string;
}

/** Who gets it: the company, or the trade in plain words when there is no contact. */
export function recipient(item: Pick<ItemOut, 'trade'>, contact: TradeContactOut | null | undefined): string {
  return contact?.company ?? TRADE_LABEL[item.trade];
}

/** Open: "Sign off". Needs a look: "Approve and send to <company>". Signed off: "Reopen". */
export function primaryAction(status: ItemStatus, company: string): ActionSpec<PrimaryKind> {
  switch (status) {
    case 'needs_review':
      return { kind: 'approve_send', label: `Approve and send to ${company}` };
    case 'closed':
      return { kind: 'reopen', label: 'Reopen' };
    default:
      return { kind: 'sign_off', label: 'Sign off' };
  }
}

/**
 * The More sheet, as DESIGN.md lists it plus the share link:
 * Open -> Send again, Mark as needs a look, Edit; Needs a look -> Dismiss item, Edit; Signed off -> (Reopen is primary).
 */
export function moreActions(item: Pick<ItemOut, 'status' | 'dispatch'>, company: string): ActionSpec<MoreKind>[] {
  const share: ActionSpec<MoreKind> = { kind: 'share', label: 'Copy link for the trade' };
  if (item.status === 'needs_review') {
    return [{ kind: 'dismiss', label: 'Dismiss item' }, { kind: 'edit', label: 'Edit' }, share];
  }
  if (item.status === 'closed') return [share];
  return [
    { kind: 'send', label: item.dispatch ? 'Send again' : `Send to ${company}` },
    { kind: 'mark_needs_look', label: 'Mark as needs a look' },
    { kind: 'edit', label: 'Edit' },
    share,
  ];
}

/** How the defect was located, in plain words. */
export const GROUNDING_LABEL: Record<Grounding, string> = {
  cloud_box: 'Outline from the cloud check',
  outline_concept: 'Outline (sample data)',
  outline_box: 'Outline (sample data)',
  cloud_box_legacy: 'Box (sample data)',
  pointed_only: 'Pointed location',
  none: 'Voice only',
};

/** Safe for values the UI doesn't know yet (a newer server): a neutral phrase instead of a blank. */
export function groundingLabel(g: string): string {
  return (GROUNDING_LABEL as Record<string, string>)[g] ?? 'Located by the models';
}

/**
 * Whether item detail shows the "Checked" section. The verifier checked the original evidence, before any
 * re-walk. Once an item is signed off, the before/after proof tells the story, and a stale "doesn't match"
 * note (say, "The frame doesn't show the defect described.") would contradict "Signed off", so it's left
 * out. Open, sent and needs-a-look items always show the check.
 */
export function showsCheck(item: Pick<ItemOut, 'status' | 'verification'>): boolean {
  return !(item.status === 'closed' && item.verification != null && !item.verification.consistent);
}

/** Who checked the item, in plain words. */
export function checkerName(provider: Provider): string {
  if (provider === 'on_device') return 'Gemini Nano on this device';
  if (provider === 'cloud') return 'Gemini in the cloud';
  if (provider === 'cloud_retry') return 'Gemini in the cloud (after a retry)';
  if (provider === 'rules') return 'Rules (no AI)';
  return 'Sample text model';
}

const FIELD_LABEL: Record<string, string> = {
  title: 'title',
  description: 'summary',
  action: 'action',
  trade: 'trade',
  room: 'room',
  location_detail: 'location',
  severity: 'severity',
  status: 'status',
};

function valueLabel(field: string | null, v: string | null): string {
  if (v == null || v === '') return 'nothing';
  if (field === 'trade') return TRADE_LABEL[v as keyof typeof TRADE_LABEL] ?? v;
  if (field === 'severity') return SEVERITY_LABEL[v as keyof typeof SEVERITY_LABEL] ?? v;
  if (field === 'status') return STATUS_LABEL[v as ItemStatus] ?? v;
  return `“${v}”`;
}

/** One History line in plain words. Human edits say so: every edit is a human override. */
export function historyText(h: HistoryEntryOut): string {
  const you = h.actor === 'human';
  switch (h.action) {
    case 'edited': {
      // A field-less edit is a whole-item write (the API notes "Drafted from the walk"):
      // there is no "from X to Y" to tell, so it says what happened.
      if (!h.field) return h.note ?? (you ? 'You edited it.' : 'Written from the walk.');
      const f = FIELD_LABEL[h.field] ?? h.field;
      return `${you ? 'You changed' : 'Changed'} the ${f} from ${valueLabel(h.field, h.from)} to ${valueLabel(h.field, h.to)}.`;
    }
    case 'status_changed': {
      if (you && h.to === 'closed') return 'You signed it off.';
      if (you && h.to === 'open' && h.from === 'closed') return 'You reopened it.';
      if (you && h.to === 'open' && h.from === 'needs_review') return 'You approved it.';
      if (you && h.to === 'needs_review') return 'You marked it as needs a look.';
      return h.note ?? `Status changed to ${valueLabel('status', h.to)}.`;
    }
    case 'dismissed':
      return h.note ?? (you ? 'You dismissed it.' : 'Dismissed.');
    default:
      return h.note ?? fallbackText(h);
  }
}

function fallbackText(h: HistoryEntryOut): string {
  switch (h.action) {
    case 'created':
      return 'Written from the walk.';
    case 'verified':
      return 'Checked against the photo and the quote.';
    case 'flagged':
      return 'Set aside for a human look.';
    case 'dispatched':
      return 'Sent to the trade.';
    case 'rewalk_checked':
      return 'Checked on the re-walk.';
    default:
      return 'Noted.';
  }
}
