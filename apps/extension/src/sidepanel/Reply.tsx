import { useEffect, useState } from 'react';
import { ClipboardCopy, MessageSquareReply, TextCursorInput, TextSelect } from 'lucide-react';
import { runTask, type TaskResult } from '../hybrid';
import { insertIntoPage, readSelection } from '../page';
import { REPLY_TONES, ReplySchema, t14Prompt, type ReplyDraft, type ReplyTone } from '../shared/prompts';
import { copyText, InferencePill } from './ui';

const TONE_LABEL: Record<ReplyTone, string> = { brief: 'Brief', friendly: 'Friendly', firm: 'Firm' };
const PREFS_KEY = 'tradeMessagePrefs';

/** No-model reply (no signal and no on-device model): a safe holding reply. */
export function ruleReply(sender: string): ReplyDraft {
  return {
    reply: `Thanks for the message. I've logged it against the punch list and we'll check it on the next re-walk, then come back to you with the status. ${sender}`,
  };
}

export function ReplyForm() {
  const [message, setMessage] = useState('');
  const [notes, setNotes] = useState('');
  const [tone, setTone] = useState<ReplyTone>('brief');
  const [sender, setSender] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<TaskResult<ReplyDraft> | null>(null);
  const [reply, setReply] = useState('');
  const [notice, setNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  useEffect(() => {
    void chrome.storage.local.get(PREFS_KEY).then((got) => {
      const p = got[PREFS_KEY] as { sender?: string } | undefined;
      if (p?.sender) setSender(p.sender);
    });
  }, []);

  async function useSelection() {
    setNotice(null);
    try {
      const sel = (await readSelection()).trim();
      if (sel) setMessage(sel);
      else setNotice({ kind: 'info', text: 'Select the email or message on the page first.' });
    } catch {
      setNotice({ kind: 'error', text: "Snagproof can't read this page. Paste the message instead." });
    }
  }

  async function draft(e: React.FormEvent) {
    e.preventDefault();
    const who = sender.trim() || 'the project team';
    setRunning(true);
    setNotice(null);
    const r = await runTask<ReplyDraft>({
      task: 'T14',
      prompt: t14Prompt({ message: message.trim(), tone, sender: who, notes: notes.trim() }),
      schema: ReplySchema,
      rules: () => ruleReply(who),
    });
    setRunning(false);
    setResult(r);
    if (r.data) setReply(r.data.reply ?? '');
    if (r.error && r.source === 'rules') setNotice({ kind: 'info', text: 'The model call failed, so Snagproof wrote a holding reply. Edit as needed.' });
    else if (r.error) setNotice({ kind: 'error', text: `Couldn't draft: ${r.error}` });
  }

  async function insert() {
    try {
      const ok = await insertIntoPage(reply);
      setNotice(ok ? { kind: 'info', text: 'Inserted into the page.' } : { kind: 'info', text: 'Click into the reply box on the page first, then try again.' });
    } catch {
      setNotice({ kind: 'error', text: "Snagproof can't write into this page. Use Copy instead." });
    }
  }

  return (
    <div>
      <form className="card stack" onSubmit={draft}>
        <div className="btns">
          <button type="button" className="btn quiet" onClick={useSelection}>
            <TextSelect aria-hidden />
            Use the selected text
          </button>
        </div>
        <label className="field">
          <span>Message to reply to</span>
          <textarea
            className="textarea"
            rows={6}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="“Hi, the electrician says the hallway outlet is fixed. Can we release the payment?”"
            data-testid="reply-message"
          />
        </label>
        <label className="field">
          <span>Facts to include (optional)</span>
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Re-walk is Thursday; item 11 is a safety item" />
        </label>
        <div className="row">
          <label className="field">
            <span>Tone</span>
            <select className="select" value={tone} onChange={(e) => setTone(e.target.value as ReplyTone)}>
              {REPLY_TONES.map((t) => (
                <option key={t} value={t}>
                  {TONE_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Your name</span>
            <input className="input" value={sender} onChange={(e) => setSender(e.target.value)} placeholder="Dana, project manager" />
          </label>
        </div>
        <button type="submit" className="btn primary wide" disabled={running || !message.trim()}>
          <MessageSquareReply aria-hidden />
          {running ? 'Drafting…' : 'Draft the reply'}
        </button>
        <p className="hint">The message stays in Chrome when Gemini Nano can run it.</p>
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
            <h2 data-testid="reply-heading">Reply draft</h2>
            <InferencePill kind={result.source} latencyMs={result.latencyMs} model={result.model} why={result.decision.explain} />
          </div>
          <div className="card stack">
            <textarea className="textarea" rows={7} value={reply} onChange={(e) => setReply(e.target.value)} data-testid="reply" aria-label="Reply draft" />
          </div>
          <div className="btns" style={{ marginTop: 12 }}>
            <button
              type="button"
              className="btn primary"
              onClick={async () => setNotice((await copyText(reply)) ? { kind: 'info', text: 'Copied the reply.' } : { kind: 'error', text: "Couldn't copy." })}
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
