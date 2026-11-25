// Play 4: say (type) a defect and draft a punch item with the real hybrid runner.
// The AI code loads only when the visitor presses Draft, so the page stays light.
import { useState, type FormEvent } from 'react';
import { Pill, TapeTab, type PillKind } from './ui';

interface Draft {
  title: string;
  action: string;
  trade: string;
  severity: string;
  room: string | null;
}

const EXAMPLES = ['The cabinet door rubs the frame when it closes', 'Outlet cover in the hallway is cracked', 'Paint drips on the bathroom door frame'];

function rulesDraft(text: string): Draft {
  const t = text.toLowerCase();
  const trade = /outlet|switch|light|wire|breaker/.test(t)
    ? 'electrical'
    : /tap|faucet|leak|drain|toilet|pipe/.test(t)
      ? 'plumbing'
      : /paint|scuff|drip|touch.?up/.test(t)
        ? 'painting'
        : /door|hinge|handle|lock/.test(t)
          ? 'doors_hardware'
          : /cabinet|trim|shelf|baseboard/.test(t)
            ? 'carpentry_millwork'
            : /tile|grout|floor/.test(t)
              ? 'flooring'
              : 'general';
  const clean = text.trim().replace(/\.$/, '');
  return { title: clean.charAt(0).toUpperCase() + clean.slice(1, 60), action: 'Inspect and fix', trade, severity: /exposed|shock|trip|sharp/.test(t) ? 'safety' : 'cosmetic', room: null };
}

export default function SayDefect() {
  const [text, setText] = useState(EXAMPLES[0]);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ draft: Draft; kind: PillKind; ms: number; why: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const run = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const [{ runTask }, { t2Prompt, ItemDraftSchema }] = await Promise.all([import('../ai/hybrid'), import('../ai/prompts')]);
      const r = await runTask<Draft>({
        task: 'T2',
        prompt: t2Prompt({ quote: text, defect: text, room: null, rooms: ['Kitchen', 'Bathroom', 'Hallway', 'Bedroom', 'Living room'], pointed: false, hasPhoto: false }),
        schema: ItemDraftSchema,
        rules: () => rulesDraft(text),
      });
      const kind: PillKind = r.inferenceSource === 'on_device' ? 'device' : r.inferenceSource === 'in_cloud' ? 'cloud' : r.inferenceSource === 'rules' ? 'rules' : 'queued';
      if (r.data) {
        setRes({
          draft: r.data,
          kind,
          ms: r.inferenceSource === 'rules' ? 0 : r.latencyMs,
          why: r.inferenceSource === 'rules' && r.error ? 'The model could not be reached here, so this draft comes from rules.' : r.decision.explain,
        });
      } else {
        setRes({ draft: rulesDraft(text), kind: 'rules', ms: 0, why: r.decision.explain || 'No model answered. Drafted with rules.' });
      }
    } catch {
      setRes({ draft: rulesDraft(text), kind: 'rules', ms: 0, why: 'The AI runner did not load here. Drafted with rules.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="say panel">
      <form className="say-form" onSubmit={run}>
        <label htmlFor="say-in" className="sr-only">
          What the inspector says
        </label>
        <input id="say-in" value={text} onChange={(e) => setText(e.target.value)} maxLength={200} autoComplete="off" />
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Drafting…' : 'Draft the item'}
        </button>
      </form>
      <div className="row-wrap">
        {EXAMPLES.slice(1).map((x) => (
          <button key={x} type="button" className="rrow-move" onClick={() => setText(x)}>
            {x}
          </button>
        ))}
      </div>
      <div aria-live="polite">
        {err ? <p className="quiet">{err}</p> : null}
        {res ? (
          <div className="icard" style={{ gridTemplateColumns: 'auto 1fr' }}>
            <TapeTab n={1} tilt={-3} label="Drafted item" />
            <div className="stack" style={{ gap: 6 }}>
              <div className="icard-t" style={{ fontSize: 17 }}>
                {res.draft.title}
              </div>
              <div className="icard-s" style={{ margin: 0 }}>
                {[res.draft.room, res.draft.trade.replace(/_/g, ' '), res.draft.severity].filter(Boolean).join(' · ')}
              </div>
              <div className="small">{res.draft.action}</div>
              <div className="row-wrap">
                <Pill kind={res.kind}>
                  {res.kind === 'device' ? 'On device' : res.kind === 'cloud' ? 'Cloud' : res.kind === 'rules' ? 'Rules (no AI)' : 'Queued for cloud'}
                  {res.ms > 0 ? ` · ${(res.ms / 1000).toFixed(1)} s` : ''}
                </Pill>
              </div>
              <p className="small quiet">{res.why}</p>
            </div>
          </div>
        ) : (
          <p className="small quiet">Nothing is saved. This only drafts the item.</p>
        )}
      </div>
    </div>
  );
}
