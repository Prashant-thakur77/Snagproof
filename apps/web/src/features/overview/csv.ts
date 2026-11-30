// Export the punch list as CSV so a PM can open it in a spreadsheet. Pure (no DOM), so it can be tested;
// the page wraps the string in a Blob download.
import { SEVERITY_LABEL, STATUS_LABEL, TRADE_LABEL, type ItemOut } from '../../api/types';

const cell = (v: unknown): string => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const COLUMNS: [string, (i: ItemOut) => unknown][] = [
  ['#', (i) => i.number],
  ['Title', (i) => i.title],
  ['Trade', (i) => TRADE_LABEL[i.trade]],
  ['Room', (i) => i.room ?? ''],
  ['Severity', (i) => SEVERITY_LABEL[i.severity]],
  ['Status', (i) => STATUS_LABEL[i.status]],
  ['Needs a look because', (i) => i.review_reason ?? ''],
  ['Description', (i) => i.description],
  ['Action', (i) => i.action],
];

export function itemsToCsv(items: ItemOut[]): string {
  const header = COLUMNS.map(([h]) => cell(h)).join(',');
  const rows = items.map((i) => COLUMNS.map(([, get]) => cell(get(i))).join(','));
  return [header, ...rows].join('\n');
}
