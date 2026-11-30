// /ask — ask the punch list in plain language. The question and the project's items go to the hybrid
// model; it answers in a sentence or two and names the items, which show below. Device first, cloud when it can't.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Mic, MicOff, Search, Sparkles } from 'lucide-react';
import { useCurrentProject } from '../api/project';
import { useItems, useProject } from '../api/hooks';
import { SEVERITY_LABEL, STATUS_LABEL, TRADE_LABEL } from '../api/types';
import { InferencePill } from '../components/InferencePill';
import { runAsk, type AskRun } from '../features/ask/ask';
import { Listener, type SpeechMode } from '../features/capture/speech';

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
  const [history, setHistory] = useState<{ q: string; run: AskRun }[]>([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speechMode, setSpeechMode] = useState<SpeechMode | null>(null);
  const [micNote, setMicNote] = useState<string | null>(null);
  const listener = useRef<Listener | null>(null);

  useEffect(() => () => listener.current?.stop(), []);

  // A question handed over from the Ctrl/⌘ K palette (/ask?q=...): ask it once the items are loaded.
  const [params, setParams] = useSearchParams();
  const handed = params.get('q');
  useEffect(() => {
    if (handed && projectId && items.data && !busy) {
      setParams({}, { replace: true });
      void ask(handed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handed, projectId, items.data]);

  async function toggleMic() {
    if (listening) {
      listener.current?.stop();
      setListening(false);
      return;
    }
    setMicNote(null);
    const l = new Listener(
      {
        onPartial: (text) => text && setQ(text),
        onFinal: (text) => {
          l.stop();
          setListening(false);
          void ask(text);
        },
        onError: (message) => {
          l.stop();
          setListening(false);
          setMicNote(message === 'not-allowed' ? 'Allow the microphone to ask out loud.' : `The microphone stopped: ${message}`);
        },
      },
      () => performance.now(),
    );
    listener.current = l;
    const mode = await l.start();
    setSpeechMode(mode);
    if (mode === 'none') {
      setMicNote('Speech recognition isn’t available in this browser. Type the question instead.');
      return;
    }
    setQ('');
    setListening(true);
  }

  async function ask(question: string) {
    const text = question.trim();
    if (!text || !projectId || busy) return;
    setQ(text);
    setBusy(true);
    setRun(null);
    try {
      const result = await runAsk(projectId, text, list);
      setRun(result);
      if (result.answer) setHistory((h) => [{ q: text, run: result }, ...h].slice(0, 6));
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
        <button
          type="button"
          onClick={() => void toggleMic()}
          disabled={busy || !projectId}
          aria-pressed={listening}
          aria-label={listening ? 'Stop listening' : 'Ask out loud'}
          className={`inline-flex min-h-12 min-w-12 items-center justify-center rounded-[12px] border px-3 disabled:opacity-50 ${listening ? 'border-tape bg-tape text-white' : 'border-hairline bg-sheet text-graphite'}`}
        >
          {listening ? <MicOff aria-hidden size={20} /> : <Mic aria-hidden size={20} />}
        </button>
        <button type="submit" disabled={!q.trim() || busy || !projectId} className="min-h-12 rounded-[12px] bg-graphite px-5 font-semibold text-white disabled:opacity-50">
          {busy ? 'Thinking…' : 'Ask'}
        </button>
      </form>

      {(listening || micNote) && (
        <p className="mt-2 text-secondary text-pencil" role="status">
          {listening ? (speechMode === 'on_device' ? 'Listening on this device… ask your question.' : 'Listening… ask your question.') : micNote}
        </p>
      )}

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
                    to={`/items/${i.id}`}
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

      {history.length > 1 && (
        <section className="mt-6" aria-label="Earlier questions">
          <h2 className="text-secondary font-semibold text-pencil">Earlier this session</h2>
          <ul className="mt-2 space-y-2">
            {history.slice(1).map((h, i) => (
              <li key={i} className="rounded-[12px] border border-hairline bg-sheet px-3 py-2">
                <button type="button" className="text-left text-body font-semibold text-tape-ink underline" onClick={() => void ask(h.q)} disabled={busy}>
                  {h.q}
                </button>
                <p className="mt-0.5 text-secondary text-pencil">{h.run.answer}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
