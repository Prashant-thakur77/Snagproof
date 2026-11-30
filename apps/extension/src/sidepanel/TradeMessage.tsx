import { useEffect, useState } from 'react';
import { ClipboardCopy, PenLine, TextCursorInput } from 'lucide-react';
import { runTask, type TaskResult } from '../hybrid';
import { insertIntoPage } from '../page';
import { TRADES, TradeMessageSchema, t10Prompt, type TradeId, type TradeMessage } from '../shared/prompts';
import { TRADE_LABEL } from '../shared/labels';
import { copyText, InferencePill } from './ui';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** No-model draft (used when there's no signal and no on-device model). */
export function ruleMessage(p: { tradeLabel: string; company: string; project: string; count: number; safety: number; sender: string }): TradeMessage {
  const safety = p.safety > 0 ? ` ${plural(p.safety, 'item')} ${p.safety === 1 ? 'is a safety issue' : 'are safety issues'}, so please start there.` : '';
  return {
    subject: `${p.project}: ${plural(p.count, 'punch item')} for ${p.company}`,
    intro: `Hi ${p.company} team, there ${p.count === 1 ? 'is' : 'are'} ${plural(p.count, `${p.tradeLabel.toLowerCase()} punch item`)} on ${p.project} for you.${safety} Each item below has a photo and a video link. Thanks, ${p.sender}`,
  };
}

const PREFS_KEY = 'tradeMessagePrefs';

export function TradeMessageForm() {
  const [trade, setTrade] = useState<TradeId>('electrical');
  const [company, setCompany] = useState('');
  const [count, setCount] = useState(3);
  const [safety, setSafety] = useState(0);
  const [project, setProject] = useState('');
  const [sender, setSender] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<TaskResult<TradeMessage> | null>(null);
  const [subject, setSubject] = useState('');
  const [intro, setIntro] = useState('');
  const [notice, setNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  useEffect(() => {
    void chrome.storage.local.get(PREFS_KEY).then((got) => {
      const p = got[PREFS_KEY] as { project?: string; sender?: string } | undefined;
      if (p?.project) setProject(p.project);
      if (p?.sender) setSender(p.sender);
    });
  }, []);

  async function draft(e: React.FormEvent) {
    e.preventDefault();
    const params = {
      tradeLabel: TRADE_LABEL[trade],
      company: company.trim() || TRADE_LABEL[trade],
      project: project.trim() || 'the project',
      count: Math.max(1, count),
      safety: Math.min(Math.max(0, safety), Math.max(1, count)),
      sender: sender.trim() || 'the project team',
    };
    void chrome.storage.local.set({ [PREFS_KEY]: { project: project.trim(), sender: sender.trim() } });
    setRunning(true);
    setNotice(null);
    const r = await runTask<TradeMessage>({ task: 'T10', prompt: t10Prompt(params), schema: TradeMessageSchema, rules: () => ruleMessage(params) });
    setRunning(false);
    setResult(r);
    if (r.data) {
      setSubject(r.data.subject ?? '');
      setIntro(r.data.intro ?? '');
    }
    if (r.error && r.source === 'rules') setNotice({ kind: 'info', text: 'The model call failed, so Snagproof wrote this with rules. Edit as needed.' });
    else if (r.error) setNotice({ kind: 'error', text: `Couldn't draft: ${r.error}` });
  }

  const full = `${subject}\n\n${intro}`.trim();

  async function insert() {
    try {
      const ok = await insertIntoPage(full);
      setNotice(ok ? { kind: 'info', text: 'Inserted into the page.' } : { kind: 'info', text: 'Click into a text box on the page first, then try again.' });
    } catch {
      setNotice({ kind: 'error', text: "Snagproof can't write into this page. Use Copy instead." });
    }
  }

  return (
    <div>
      <form className="card stack" onSubmit={draft}>
        <div className="row">
          <label className="field">
            <span>Trade</span>
            <select className="select" value={trade} onChange={(e) => setTrade(e.target.value as TradeId)}>
              {TRADES.map((t) => (
                <option key={t} value={t}>
                  {TRADE_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Company</span>
            <input className="input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Ace Electric" />
          </label>
        </div>
        <div className="row">
          <label className="field">
            <span>Items</span>
            <input className="input" type="number" min={1} max={200} inputMode="numeric" value={count} onChange={(e) => setCount(Number(e.target.value) || 1)} />
          </label>
          <label className="field">
            <span>Safety items</span>
            <input className="input" type="number" min={0} max={200} inputMode="numeric" value={safety} onChange={(e) => setSafety(Number(e.target.value) || 0)} />
          </label>
        </div>
        <div className="row">
          <label className="field">
            <span>Project</span>
            <input className="input" value={project} onChange={(e) => setProject(e.target.value)} placeholder="Maple Court, unit 4B" />
          </label>
          <label className="field">
            <span>Your name</span>
            <input className="input" value={sender} onChange={(e) => setSender(e.target.value)} placeholder="Dana, project manager" />
          </label>
        </div>
        <button type="submit" className="btn primary wide" disabled={running}>
          <PenLine aria-hidden />
          {running ? 'Drafting…' : 'Draft the message'}
        </button>
      </form>

      {running && (
        <div className="result-head">
          <h2>Drafting</h2>
          <InferencePill kind="running" />
        </div>
      )}

      {result && !running && result.data && (
        <div aria-live="polite">
          <div className="result-head">
            <h2 data-testid="message-heading">Message draft</h2>
            <InferencePill kind={result.source} latencyMs={result.latencyMs} model={result.model} why={result.decision.explain} />
          </div>
          <div className="card stack">
            <label className="field">
              <span>Subject</span>
              <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} data-testid="subject" />
            </label>
            <label className="field">
              <span>Intro</span>
              <textarea className="textarea" rows={6} value={intro} onChange={(e) => setIntro(e.target.value)} data-testid="intro" />
            </label>
            <p className="hint">The item list follows the intro when you send from Snagproof.</p>
          </div>
          <div className="btns" style={{ marginTop: 12 }}>
            <button
              type="button"
              className="btn primary"
              onClick={async () => setNotice((await copyText(full)) ? { kind: 'info', text: 'Copied the subject and intro.' } : { kind: 'error', text: "Couldn't copy." })}
            >
              <ClipboardCopy aria-hidden />
              Copy
            </button>
            <button type="button" className="btn quiet" onClick={insert}>
              <TextCursorInput aria-hidden />
              Insert into the page
            </button>
          </div>
        </div>
      )}
      {result && !running && !result.data && result.source === 'queued' && (
        <p className="notice" role="status">
          {result.decision.explain}.
        </p>
      )}
      {notice && (
        <p className={`notice ${notice.kind === 'error' ? 'error' : ''}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
          {notice.text}
        </p>
      )}
    </div>
  );
}
