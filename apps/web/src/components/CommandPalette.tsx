// Ctrl/⌘ K: jump to any tool, open any punch item by title, or ask the punch list a question.
// Mounted once at the top, so it works on every screen. Other components can open it with
// window.dispatchEvent(new Event(OPEN_PALETTE)).
import { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Camera, ClipboardList, Clapperboard, Cpu, FileText, MessageCircleQuestion, Search, SlidersHorizontal, Users, Video } from 'lucide-react';
import { useCurrentProject } from '../api/project';
import { useItems } from '../api/hooks';
import { STATUS_LABEL, TRADE_LABEL } from '../api/types';
import { go } from '../lib/go';
import { cx } from '../lib/cx';

export const OPEN_PALETTE = 'snagproof:palette';

interface Entry {
  key: string;
  label: string;
  hint: string;
  Icon: typeof Search;
  path: string;
}

const TOOLS: Entry[] = [
  { key: 't-app', label: 'Punch list', hint: 'Every open item', Icon: ClipboardList, path: '/app' },
  { key: 't-capture', label: 'Capture a walk', hint: 'Point, talk, keep walking', Icon: Camera, path: '/capture' },
  { key: 't-overview', label: 'Project overview', hint: 'Handover readiness, charts, report', Icon: BarChart3, path: '/overview' },
  { key: 't-ask', label: 'Ask the punch list', hint: 'Plain-language questions', Icon: MessageCircleQuestion, path: '/ask' },
  { key: 't-sweep', label: 'Walk-video sweep', hint: 'Find what the walk missed', Icon: Clapperboard, path: '/sweep' },
  { key: 't-owner', label: 'Owner update', hint: 'Written by Gemini Nano', Icon: FileText, path: '/assistant' },
  { key: 't-trades', label: 'Trades', hint: 'Each trade’s list and dispatch', Icon: Users, path: '/trades' },
  { key: 't-walks', label: 'Walks', hint: 'Walks and re-walks', Icon: Video, path: '/walks' },
  { key: 't-console', label: 'Hybrid Console', hint: 'Where every task runs, live', Icon: SlidersHorizontal, path: '/console' },
  { key: 't-check', label: 'AI check', hint: 'Gemini Nano status and a test call', Icon: Cpu, path: '/check' },
];

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const { projectId } = useCurrentProject();
  const items = useItems(open ? (projectId ?? undefined) : undefined);

  useEffect(() => {
    // Reset before opening (not after), so the first keystrokes typed into the fresh input are kept.
    const show = () => {
      setQ('');
      setActive(0);
      setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => {
          if (!o) {
            setQ('');
            setActive(0);
          }
          return !o;
        });
      } else if (e.key === 'Escape') setOpen(false);
    };
    const onOpen = show;
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_PALETTE, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_PALETTE, onOpen);
    };
  }, []);

  const results = useMemo<Entry[]>(() => {
    const n = norm(q);
    const tools = n ? TOOLS.filter((t) => norm(`${t.label} ${t.hint}`).includes(n)) : TOOLS;
    const list = items.data?.items ?? [];
    const found = n
      ? list
          .filter((i) => norm(`${i.number} ${i.title} ${i.room ?? ''} ${TRADE_LABEL[i.trade]}`).includes(n))
          .slice(0, 6)
          .map<Entry>((i) => ({
            key: `i-${i.id}`,
            label: `#${i.number} ${i.title}`,
            hint: `${TRADE_LABEL[i.trade]} · ${i.room ?? 'no room'} · ${STATUS_LABEL[i.status]}`,
            Icon: ClipboardList,
            path: `/items/${i.id}`,
          }))
      : [];
    const ask: Entry[] = n.length > 2 ? [{ key: 'ask', label: `Ask: “${q.trim()}”`, hint: 'Answered from this project’s items', Icon: MessageCircleQuestion, path: `/ask?q=${encodeURIComponent(q.trim())}` }] : [];
    return [...found, ...tools, ...ask];
  }, [q, items.data, projectId]);

  if (!open) return null;

  const choose = (e: Entry | undefined) => {
    if (!e) return;
    setOpen(false);
    go(e.path);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-[rgba(31,28,25,0.45)] px-4 pt-[12vh]" onMouseDown={() => setOpen(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Jump to"
        className="w-full max-w-[560px] overflow-hidden rounded-[16px] border border-hairline bg-sheet text-graphite shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-hairline px-4">
          <Search aria-hidden size={18} className="text-pencil" />
          <input
            ref={input}
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(results.length - 1, a + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                choose(results[active]);
              }
            }}
            placeholder="Jump to a tool, find an item, or ask a question…"
            aria-label="Search tools and punch items"
            className="min-h-14 flex-1 bg-transparent text-body outline-none"
          />
          <kbd className="rounded-[6px] border border-hairline px-1.5 text-[12px] text-pencil">Esc</kbd>
        </div>
        <ul role="listbox" className="max-h-[52vh] overflow-y-auto p-2">
          {results.length === 0 && <li className="px-3 py-4 text-body text-pencil">Nothing matches. Try a trade, a room or an item number.</li>}
          {results.map((r, i) => (
            <li key={r.key} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(r)}
                className={cx('flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left', i === active && 'bg-tape-tint')}
              >
                <r.Icon aria-hidden size={18} className="shrink-0 text-tape-ink" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-semibold">{r.label}</span>
                  <span className="block truncate text-secondary text-pencil">{r.hint}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
