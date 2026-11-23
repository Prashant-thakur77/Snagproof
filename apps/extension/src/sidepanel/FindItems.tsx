import { useCallback, useEffect, useRef, useState } from 'react';
import { ClipboardCopy, Save, ScanText, TextSelect, X } from 'lucide-react';
import { runTask, type TaskResult } from '../hybrid';
import { readSelection } from '../page';
import { saveItems, SignInUnavailable } from '../save';
import { ExtractedItemsSchema, SEVERITIES, TRADES, t11Prompt, type ExtractedItems, type SeverityId, type TradeId } from '../shared/prompts';
import { DEFAULT_ROOMS, SEVERITY_LABEL, TRADE_LABEL } from '../shared/labels';
import { copyText, InferencePill } from './ui';

type Item = ExtractedItems['items'][number] & { key: number };

let keySeq = 1;

export function punchListText(items: Item[]): string {
  return items
    .map((it, i) => {
      const meta = [it.room, it.trade ? TRADE_LABEL[it.trade] : null, it.severity ? SEVERITY_LABEL[it.severity] : null].filter(Boolean).join(' · ');
      return `${i + 1}. ${it.title}${meta ? ` (${meta})` : ''}${it.quote ? `\n   "${it.quote}"` : ''}`;
    })
    .join('\n');
}

export function FindItems() {
  const [text, setText] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<TaskResult<ExtractedItems> | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [notice, setNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const runRef = useRef<(t: string) => void>(() => {});

  const run = useCallback(async (input: string) => {
    const body = input.trim();
    if (!body) {
      setNotice({ kind: 'error', text: 'Paste or select some text first.' });
      return;
    }
    setRunning(true);
    setNotice(null);
    setResult(null);
    const r = await runTask<ExtractedItems>({ task: 'T11', prompt: t11Prompt({ rooms: DEFAULT_ROOMS, text: body }), schema: ExtractedItemsSchema });
    setRunning(false);
    setResult(r);
    const found = (r.data?.items ?? []).filter((it) => it && it.title);
    setItems(found.map((it) => ({ ...it, key: keySeq++ })));
    if (r.source === 'queued') setNotice({ kind: 'info', text: `${r.decision.explain}. Your text is kept here; try again when you're back online.` });
    else if (r.error) setNotice({ kind: 'error', text: `Couldn't finish: ${r.error}` });
    else if (found.length === 0) setNotice({ kind: 'info', text: 'No punch items in this text.' });
  }, []);
  runRef.current = (t) => {
    setText(t);
    void run(t);
  };

  // Text handed over by the right-click menu (the background worker puts it in session storage).
  useEffect(() => {
    const take = async () => {
      const got = await chrome.storage.session.get('pendingSelection');
      const p = got.pendingSelection as { text: string } | undefined;
      if (p?.text) {
        await chrome.storage.session.remove('pendingSelection');
        runRef.current(p.text);
      }
    };
    void take();
    const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'session' && changes.pendingSelection?.newValue) void take();
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, []);

  async function useSelection() {
    setNotice(null);
    try {
      const sel = (await readSelection()).trim();
      if (!sel) {
        setNotice({ kind: 'info', text: 'Nothing is selected on the page. Select some text, or paste it below.' });
        return;
      }
      setText(sel);
    } catch {
      setNotice({ kind: 'error', text: "Snagproof can't read this page. Paste the text instead." });
    }
  }

  function update(key: number, patch: Partial<Item>) {
    setItems((list) => list.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  }

  async function copy() {
    const ok = await copyText(punchListText(items));
    setNotice(ok ? { kind: 'info', text: `Copied ${items.length} ${items.length === 1 ? 'item' : 'items'} as a punch list.` } : { kind: 'error', text: "Couldn't copy. Select the items and copy them by hand." });
  }

  async function save() {
    setNotice({ kind: 'info', text: 'Saving…' });
    try {
      await saveItems(items.map(({ key: _k, ...it }) => it), { source: 'extension' });
      setNotice({ kind: 'info', text: `Saved ${items.length} ${items.length === 1 ? 'item' : 'items'} to your account.` });
    } catch (err) {
      if (err instanceof SignInUnavailable) {
        setNotice({ kind: 'error', text: "Saving needs sign-in, which isn't set up on this project yet. Copy still works." });
      } else {
        setNotice({ kind: 'error', text: `Couldn't save: ${err instanceof Error ? err.message : String(err)}. Copy still works.` });
      }
    }
  }

  return (
    <div>
      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault();
          void run(text);
        }}
      >
        <label className="field">
          <span>Text to check</span>
          <textarea
            className="textarea big"
            name="source"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste an email, meeting notes or a site report. Or select text on the page and use the button below."
          />
        </label>
        <div className="btns">
          <button type="button" className="btn quiet" onClick={useSelection}>
            <TextSelect aria-hidden />
            Use the selected text
          </button>
          <button type="submit" className="btn primary" disabled={running || !text.trim()}>
            <ScanText aria-hidden />
            {running ? 'Finding items…' : 'Find punch items'}
          </button>
        </div>
        <p className="hint">Tip: select text on any page, right-click and choose "Find punch items with Snagproof".</p>
      </form>

      {running && (
        <div className="result-head">
          <h2>Reading the text</h2>
          <InferencePill kind="running" />
        </div>
      )}

      {result && !running && (
        <div aria-live="polite">
          <div className="result-head">
            <h2 data-testid="items-heading">
              {items.length} {items.length === 1 ? 'item' : 'items'} found
            </h2>
            <InferencePill kind={result.source} latencyMs={result.latencyMs} model={result.model} why={result.decision.explain} />
          </div>
          {items.map((it, i) => (
            <article key={it.key} className="card item stack" aria-label={`Item ${i + 1}`} data-testid="item">
              <div className="item-top">
                <span className="item-num" aria-hidden>
                  {i + 1}
                </span>
                <label className="field" style={{ flex: 1 }}>
                  <span className="sr-only">Title</span>
                  <input className="input" value={it.title} onChange={(e) => update(it.key, { title: e.target.value })} style={{ fontWeight: 650 }} />
                </label>
                <button type="button" className="icon-btn" aria-label={`Remove item ${i + 1}`} onClick={() => setItems((l) => l.filter((x) => x.key !== it.key))}>
                  <X aria-hidden />
                </button>
              </div>
              <div className="row">
                <label className="field">
                  <span>Room</span>
                  <input className="input" value={it.room ?? ''} onChange={(e) => update(it.key, { room: e.target.value || null })} />
                </label>
                <label className="field">
                  <span>Trade</span>
                  <select className="select" value={it.trade ?? ''} onChange={(e) => update(it.key, { trade: (e.target.value || null) as TradeId | null })}>
                    <option value="">Not set</option>
                    {TRADES.map((t) => (
                      <option key={t} value={t}>
                        {TRADE_LABEL[t]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="field">
                <span>Severity</span>
                <select
                  className={`select ${it.severity === 'safety' ? 'sev-safety' : ''}`}
                  value={it.severity ?? ''}
                  onChange={(e) => update(it.key, { severity: (e.target.value || null) as SeverityId | null })}
                >
                  <option value="">Not set</option>
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>
                      {SEVERITY_LABEL[s]}
                    </option>
                  ))}
                </select>
              </label>
              {it.quote && <blockquote className="quote">"{it.quote}"</blockquote>}
              <InferencePill kind={result.source} latencyMs={result.latencyMs} model={result.model} why={result.decision.explain} />
            </article>
          ))}
          {items.length > 0 && (
            <div className="btns" style={{ marginTop: 12 }}>
              <button type="button" className="btn primary" onClick={copy}>
                <ClipboardCopy aria-hidden />
                Copy as punch list
              </button>
              <button type="button" className="btn quiet" onClick={save}>
                <Save aria-hidden />
                Save to my project
              </button>
            </div>
          )}
        </div>
      )}
      {notice && (
        <p className={`notice ${notice.kind === 'error' ? 'error' : ''}`} role={notice.kind === 'error' ? 'alert' : 'status'} data-testid="notice">
          {notice.text}
        </p>
      )}
      {!result && !running && !notice && (
        <p className="empty">Snagproof pulls each defect out of the text with its room, trade and severity. Gemini Nano does it on this computer when it can.</p>
      )}
    </div>
  );
}
