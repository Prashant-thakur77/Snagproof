// PM tools: the owner update (T9) and trade message intros (T10), written on this computer by Gemini Nano
// when Chrome has it (client names and disputes stay on the laptop), with the cloud as the fallback.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useCurrentProject } from '../api/project';
import { useItems, useProject } from '../api/hooks';
import { loadRemoteConfig } from '../firebase/app';
import { deviceState, setPrivateSite, setRemoteConfig, subscribeDevice } from '../ai/device';
import { onDeviceStatus, prepareOnDeviceModel, runTask, streamTask, type TaskResult } from '../ai/hybrid';
import { t9StreamPrompt, t10Prompt, TradeMessageSchema, type TradeMessage } from '../ai/prompts';
import { InferencePill, type InferenceKind } from '../components/InferencePill';
import { PushedBar } from '../components';
import { SEVERITY_LABEL, STATUS_LABEL, TRADE_LABEL, type Trade } from '../api/types';

const kindOf = (r: TaskResult<unknown>): InferenceKind =>
  r.inferenceSource === 'on_device' ? 'on_device' : r.inferenceSource === 'in_cloud' ? 'in_cloud' : r.inferenceSource === 'rules' ? 'rules' : r.inferenceSource === 'queued' ? 'queued' : 'skipped';

export default function AssistantPage() {
  const { projectId } = useCurrentProject();
  const project = useProject(projectId ?? undefined);
  const items = useItems(projectId ?? undefined);
  const [nano, setNano] = useState('checking');
  const [progress, setProgress] = useState<number | null>(null);
  const privateSite = useSyncExternalStore(subscribeDevice, () => deviceState().privateSite);
  const [summary, setSummary] = useState<TaskResult<string> | null>(null);
  const [streamed, setStreamed] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [trade, setTrade] = useState<Trade | ''>('');
  const [message, setMessage] = useState<TaskResult<TradeMessage> | null>(null);

  useEffect(() => {
    void loadRemoteConfig().then(setRemoteConfig);
    void onDeviceStatus(false).then(setNano);
  }, []);

  const list = useMemo(() => items.data?.items ?? [], [items.data]);
  const trades = useMemo(() => [...new Set(list.map((i) => i.trade))], [list]);

  async function writeSummary() {
    if (!project.data) return;
    setBusy('summary');
    setSummary(null);
    setStreamed('');
    const counts = project.data.counts;
    const r = await streamTask({
      task: 'T9',
      prompt: t9StreamPrompt({
        project: project.data.name,
        asOf: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        counts: `${counts.open} open, ${counts.needs_review} need a look, ${counts.signed_off} signed off`,
        safety: list.filter((i) => i.severity === 'safety' && i.status !== 'closed').map((i) => `${i.number}. ${i.title}`),
        lines: list.slice(0, 60).map((i) => `${i.number}. ${i.title} | ${TRADE_LABEL[i.trade]} | ${i.room ?? 'no room'} | ${STATUS_LABEL[i.status]}${i.review_reason ? ` | ${i.review_reason}` : ''}`),
      }),
      privacyStrict: privateSite,
      onText: setStreamed,
      context: { projectId: projectId ?? undefined },
    });
    setSummary(r);
    setBusy(null);
  }

  async function writeMessage() {
    if (!project.data || !trade) return;
    setBusy('message');
    const mine = list.filter((i) => i.trade === trade && i.status !== 'closed');
    const company = project.data.trades.find((t) => t.trade === trade)?.company ?? TRADE_LABEL[trade];
    const r = await runTask<TradeMessage>({
      task: 'T10',
      prompt: t10Prompt({ tradeLabel: TRADE_LABEL[trade], company, project: project.data.name, count: mine.length, safety: mine.filter((i) => i.severity === 'safety').length, sender: 'the project manager' }),
      schema: TradeMessageSchema,
      privacyStrict: privateSite,
      context: { projectId: projectId ?? undefined },
    });
    setMessage(r);
    setBusy(null);
  }

  return (
    <div className="pb-10">
      <PushedBar backTo="/app" backLabel="Punch list" title="Owner update and messages" />
      <div className="space-y-4 px-4 pt-2 text-graphite">
        <p className="text-body text-pencil">
          Written on this computer by Gemini Nano when Chrome has it, so client names and disputes stay on the laptop. Without it, the cloud writes them.
        </p>
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="rounded-full border border-hairline bg-sheet px-3 py-1">Gemini Nano: {progress != null ? `downloading ${Math.round(progress * 100)}%` : nano}</span>
          {nano !== 'available' && nano !== 'unavailable' && nano !== 'checking' && (
            <button
              type="button"
              className="min-h-9 rounded-full bg-tape-ink px-3 font-semibold text-white"
              onClick={async () => {
                setProgress(0);
                try {
                  setNano(await prepareOnDeviceModel(setProgress));
                } finally {
                  setProgress(null);
                }
              }}
            >
              Download the on-device model
            </button>
          )}
          <label className="inline-flex min-h-9 items-center gap-2">
            <input type="checkbox" checked={privateSite} onChange={(e) => setPrivateSite(e.target.checked)} className="size-5" />
            Private site: keep everything on this computer
          </label>
        </div>

        <section className="rounded-[14px] border border-hairline bg-sheet p-4">
          <h2 className="text-card font-semibold">Owner update</h2>
          <p className="text-secondary text-pencil">{project.data ? `${project.data.name}: ${list.length} items.` : 'Loading the project…'}</p>
          <button type="button" disabled={!project.data || busy != null} onClick={writeSummary} className="mt-3 min-h-12 rounded-[12px] bg-graphite px-4 font-semibold text-white disabled:opacity-50">
            {busy === 'summary' ? 'Writing…' : 'Write this week’s update'}
          </button>
          {(busy === 'summary' || summary) && (
            <div className="mt-3 space-y-2" aria-live="polite">
              {summary ? (
                <InferencePill kind={kindOf(summary)} model={summary.model} latencyMs={summary.latencyMs} why={summary.decision.explain} />
              ) : (
                <InferencePill kind="running" />
              )}
              {streamed && <div className="whitespace-pre-wrap text-body">{streamed}</div>}
              {summary && !summary.data && (
                <p className="text-body text-hold-ink">{summary.inferenceSource === 'queued' ? summary.decision.explain : `It didn’t go through: ${summary.error ?? 'no answer'}`}</p>
              )}
              {summary?.data && (
                <div className="flex flex-wrap gap-4">
                  <button type="button" className="min-h-11 text-body text-tape-ink underline" onClick={() => navigator.clipboard?.writeText(summary.data!)}>
                    Copy the update
                  </button>
                  <button type="button" className="min-h-11 text-body text-tape-ink underline" onClick={() => window.print()}>
                    Print the owner report or save it as a PDF
                  </button>
                  <a
                    className="inline-flex min-h-11 items-center text-body text-tape-ink underline"
                    href={`mailto:?subject=${encodeURIComponent(`${project.data?.name ?? 'Project'}: punch list update`)}&body=${encodeURIComponent(summary.data!)}`}
                  >
                    Email it
                  </a>
                  {typeof navigator !== 'undefined' && 'share' in navigator && (
                    <button
                      type="button"
                      className="min-h-11 text-body text-tape-ink underline"
                      onClick={() => void navigator.share({ title: `${project.data?.name ?? 'Project'}: punch list update`, text: summary.data! }).catch(() => {})}
                    >
                      Share
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="rounded-[14px] border border-hairline bg-sheet p-4">
          <h2 className="text-card font-semibold">Message to a trade</h2>
          <label className="mt-2 block text-secondary text-pencil" htmlFor="trade">Trade</label>
          <select id="trade" value={trade} onChange={(e) => setTrade(e.target.value as Trade)} className="mt-1 min-h-12 w-full rounded-[12px] border border-hairline bg-sheet px-3 text-body">
            <option value="">Choose a trade</option>
            {trades.map((t) => (
              <option key={t} value={t}>{TRADE_LABEL[t]}</option>
            ))}
          </select>
          <button type="button" disabled={!trade || busy != null} onClick={writeMessage} className="mt-3 min-h-12 rounded-[12px] bg-graphite px-4 font-semibold text-white disabled:opacity-50">
            {busy === 'message' ? 'Writing…' : 'Write the message'}
          </button>
          {message && (
            <div className="mt-3 space-y-2" aria-live="polite">
              <InferencePill kind={kindOf(message)} model={message.model} latencyMs={message.latencyMs} why={message.decision.explain} />
              {message.data ? (
                <>
                  <p className="text-body font-semibold">{message.data.subject}</p>
                  <p className="text-body">{message.data.intro}</p>
                </>
              ) : (
                <p className="text-body text-hold-ink">{message.error ?? message.decision.explain}</p>
              )}
            </div>
          )}
        </section>
      </div>

      {summary?.data && project.data && createPortal(
        <article className="print-report" aria-hidden="true">
          <header>
            <p className="pr-kicker">Owner report</p>
            <h1>{project.data.name}</h1>
            <p className="pr-meta">
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · {project.data.counts.open} open ·{' '}
              {project.data.counts.needs_review} need a look · {project.data.counts.signed_off} signed off
            </p>
          </header>
          <section className="pr-update">{summary.data}</section>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Item</th>
                <th>Trade</th>
                <th>Room</th>
                <th>Severity</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {list
                .filter((i) => i.status !== 'closed')
                .map((i) => (
                  <tr key={i.id}>
                    <td>{i.number}</td>
                    <td>
                      <strong>{i.title}</strong>
                      {i.review_reason && <span className="pr-why">{i.review_reason}</span>}
                    </td>
                    <td>{TRADE_LABEL[i.trade]}</td>
                    <td>{i.room ?? '—'}</td>
                    <td>{SEVERITY_LABEL[i.severity]}</td>
                    <td>{STATUS_LABEL[i.status]}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          <footer>
            Prepared with Snagproof. The update was written {summary.inferenceSource === 'on_device' ? 'on this computer by Gemini Nano' : `in the cloud by ${summary.model}`}; every item links to its photo
            evidence in the project.
          </footer>
        </article>,
        document.body,
      )}
    </div>
  );
}
