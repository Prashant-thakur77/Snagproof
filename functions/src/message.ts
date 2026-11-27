// Builds the message a trade receives: the same words as the web app's dispatch preview.
import { tradeLabel } from './trades';

export const APP_ORIGIN = 'https://snagproof-hybrid.web.app';

export interface MessageItem {
  id: string;
  number: number;
  title: string;
  room?: string | null;
  location_detail?: string | null;
  action?: string | null;
}

export interface TradeMessage {
  heading: string;
  lines: { item_id: string; number: number; title: string; line: string; url: string }[];
  text: string;
}

export function itemUrl(projectId: string, itemId: string): string {
  return `${APP_ORIGIN}/items/${encodeURIComponent(`${projectId}~${itemId}`)}`;
}

function sentence(s: string): string {
  const t = s.trim().replace(/[.\s]+$/, '');
  return t ? `${t}.` : '';
}

export function buildTradeMessage(projectId: string, projectName: string, trade: string, items: MessageItem[]): TradeMessage {
  const sorted = [...items].sort((a, b) => a.number - b.number);
  const n = sorted.length;
  const heading = `${projectName}: ${n} ${tradeLabel(trade).toLowerCase()} ${n === 1 ? 'item' : 'items'}`;
  const lines = sorted.map((i) => {
    const where = [i.room, i.location_detail].map((s) => (s ?? '').trim()).filter(Boolean).join(', ');
    const line = [sentence(where), sentence(i.action ?? '')].filter(Boolean).join(' ');
    return { item_id: i.id, number: i.number, title: i.title, line, url: itemUrl(projectId, i.id) };
  });
  const text = [heading, ...lines.map((l) => [`${l.number}. ${l.title}`, l.line, `View item: ${l.url}`].filter(Boolean).join('\n'))].join('\n\n');
  return { heading, lines, text };
}

export function dispatchSummary(channel: 'slack' | 'outbox', count: number, ok: boolean, error?: string | null): string {
  const n = `${count} ${count === 1 ? 'item' : 'items'}`;
  if (channel === 'slack') return ok ? `Posted ${n} to Slack` : `Slack post failed${error ? ` (${error})` : ''}; copy the link instead`;
  return `Copied a link for ${n}`;
}
