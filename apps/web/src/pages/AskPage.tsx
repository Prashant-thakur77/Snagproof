// /ask — ask the punch list in plain language. The question and the project's items go to the hybrid
// model; it answers in a sentence or two and names the items, which show below. Device first, cloud when it can't.
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Search, Sparkles } from 'lucide-react';
import { useCurrentProject } from '../api/project';
import { useItems, useProject } from '../api/hooks';
import { SEVERITY_LABEL, STATUS_LABEL, TRADE_LABEL } from '../api/types';
import { InferencePill } from '../components/InferencePill';
import { runAsk, type AskRun } from '../features/ask/ask';

const SUGGESTIONS = [
  'Which items are safety and still open?',
  'What does the electrician need to fix?',
  'Anything in the kitchen that needs a look?',
  'How many items are signed off?',
];

export default function AskPage() {
  const { projectId } = useCurrentProject();
  const project = useProject(projectId ?? undefined);
  const items = useItems(projectId ?? undefined);
  const list = useMemo(() => items.data?.items ?? [], [items.data]);
  const [q, setQ] = useState('');
  const [run, setRun] = useState<AskRun | null>(null);
  const [busy, setBusy] = useState(false);

  async function ask(question: string) {
    const text = question.trim();
    if (!text || !projectId || busy) return;
    setQ(text);
    setBusy(true);
    setRun(null);
    try {
      setRun(await runAsk(projectId, text, list));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-[840px] px-4 pb-16 pt-[calc(var(--sat)+16px)] text-graphite">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="font-expanded text-display font-semibold">Ask the punch list</h1>
        <Link to="/app" className="ml-auto text-body text-tape-ink underline">Punch list</Link>
        <Link to="/overview" className="text-body text-tape-ink underline">Overview</Link>
      </header>
      <p className="mt-2 text-body text-pencil">
        {project.data ? project.data.name : 'Loading the project…'} · ask in plain words. Gemini Nano answers on this computer when it can, the cloud when it can’t, grounded only in this project’s items.
      </p>

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(q);
        }}
      >
        <span className="flex flex-1 items-center gap-2 rounded-[12px] border border-hairline bg-sheet px-3">
          <Search aria-hidden size={18} className="text-pencil" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="e.g. safety items that still need a look"
            aria-label="Ask about this project"
            className="min-h-12 flex-1 bg-transparent text-body outline-none"
          />
        </span>
        <button type="submit" disabled={!q.trim() || busy || !projectId} className="min-h-12 rounded-[12px] bg-graphite px-5 font-semibold text-white disabled:opacity-50">
          {busy ? 'Thinking…' : 'Ask'}
        </button>
      </form>

      <div className="mt-2 flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" onClick={() => void ask(s)} disabled={busy || !projectId} className="min-h-9 rounded-full border border-hairline bg-sheet px-3 text-[13px] text-pencil disabled:opacity-50">
            {s}
          </button>
        ))}
      </div>

      {run && (
        <section className="mt-5" aria-live="polite">
          <div className="rounded-[16px] border border-hairline bg-sheet p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles aria-hidden size={18} className="text-tape-ink" />
              <InferencePill kind={run.kind} model={run.model} latencyMs={run.latencyMs} why={run.explain} />
            </div>
            <p className="mt-2 whitespace-pre-wrap text-card">{run.answer || (run.error ? `It didn’t go through: ${run.error}` : 'No answer.')}</p>
          </div>

          {run.matches.length > 0 && (
            <ul className="mt-3 space-y-2">
              {run.matches.map((i) => (
                <li key={i.id}>
                  <Link
                    to={`/items/${encodeURIComponent(`${projectId}~${i.id}`)}`}
                    className="flex items-center gap-3 rounded-[12px] border border-hairline bg-sheet px-3 py-2"
                  >
                    <span className="inline-flex h-6 min-w-9 items-center justify-center rounded-[6px] bg-tape-tint px-1.5 text-tape-sm font-semibold text-tape-ink">{i.number}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body font-semibold">{i.title}</span>
                      <span className="block text-secondary text-pencil">{TRADE_LABEL[i.trade]} · {i.room ?? 'no room'} · {SEVERITY_LABEL[i.severity]} · {STATUS_LABEL[i.status]}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
