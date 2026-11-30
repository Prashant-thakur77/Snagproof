// /sweep — the walk-video sweep. Drop in a recording from smart glasses, a helmet cam or a phone;
// Gemini in the cloud scans it frame by frame and proposes the defects the inspector walked past.
// Video-scale input is cloud-only, so this is the half of the hybrid story the device never runs.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Clapperboard, Plus, Check, Film } from 'lucide-react';
import { useItems } from '../api/hooks';
import { ensureOwnProject } from '../api/firebase';
import { loadRemoteConfig } from '../firebase/app';
import { setRemoteConfig } from '../ai/device';
import { TRADE_LABEL, SEVERITY_LABEL } from '../api/types';
import { InferencePill } from '../components/InferencePill';
import { extractFrames, runSweep, addSweepItem, type Frame, type SweepItem, type SweepRun } from '../features/sweep/sweep';
import { cx } from '../lib/cx';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default function SweepPage() {
  const [projectId, setProjectId] = useState<string | null>(null);
  const items = useItems(projectId ?? undefined);
  const existingTitles = useMemo(() => (items.data?.items ?? []).filter((i) => i.status !== 'closed').map((i) => i.title), [items.data]);
  const [stage, setStage] = useState<'idle' | 'sampling' | 'sweeping' | 'done'>('idle');
  const [frames, setFrames] = useState<Frame[]>([]);
  const [run, setRun] = useState<SweepRun | null>(null);
  const [added, setAdded] = useState<Record<string, number | 'adding'>>({});
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void loadRemoteConfig().then(setRemoteConfig);
    ensureOwnProject().then(setProjectId).catch(() => setProjectId(null));
  }, []);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setRun(null);
    setAdded({});
    setFrames([]);
    setFileName(file.name);
    setStage('sampling');
    try {
      const fr = await extractFrames(file);
      setFrames(fr);
      setStage('sweeping');
      const result = await runSweep(projectId ?? 'local-only', fr, existingTitles);
      setRun(result);
      setStage('done');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The sweep could not run.');
      setStage('idle');
    }
  }

  async function trySample() {
    setError(null);
    try {
      const res = await fetch('/sample/walk.webm');
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      await onFile(new File([blob], 'sample-walk.webm', { type: 'video/webm' }));
    } catch {
      setError('The sample clip could not be loaded.');
    }
  }

  async function add(item: SweepItem) {
    if (!projectId || added[item.id]) return;
    setAdded((a) => ({ ...a, [item.id]: 'adding' }));
    try {
      const number = await addSweepItem(projectId, item);
      setAdded((a) => ({ ...a, [item.id]: number }));
    } catch {
      setAdded((a) => {
        const { [item.id]: _drop, ...rest } = a;
        return rest;
      });
      setError('That item couldn’t be saved. Check you’re signed in and online.');
    }
  }

  const busy = stage === 'sampling' || stage === 'sweeping';
  const findings = run?.items ?? [];
  const fresh = findings.filter((f) => !f.duplicate);
  const toAdd = fresh.filter((f) => added[f.id] == null);
  const [addingAll, setAddingAll] = useState(false);

  async function addAll() {
    setAddingAll(true);
    for (const f of toAdd) await add(f); // one at a time, so item numbers stay in order
    setAddingAll(false);
  }

  return (
    <div className="mx-auto max-w-[1000px] px-4 pb-16 pt-[calc(var(--sat)+16px)] text-graphite">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="font-expanded text-display font-semibold">Walk-video sweep</h1>
        <Link to="/capture" className="ml-auto text-body text-tape-ink underline">Capture</Link>
        <Link to="/app" className="text-body text-tape-ink underline">Punch list</Link>
      </header>
      <p className="mt-2 max-w-[70ch] text-body text-pencil">
        Drop in a walk recorded on smart glasses, a helmet cam or a phone. Gemini in the cloud watches the whole clip and
        proposes the defects that were walked past — each one lands as “Needs a look”, with the moment it appears, so nothing
        from the footage is lost. Video-scale input is cloud-only, so this is the half of the hybrid the device never runs.
      </p>

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void onFile(e.dataTransfer.files?.[0]);
        }}
        className="mt-5 rounded-[16px] border-2 border-dashed border-hairline bg-sheet p-6 text-center"
      >
        <Clapperboard aria-hidden className="mx-auto" />
        <p className="mt-2 text-body font-semibold">{fileName || 'Drop a walk video here, or choose one'}</p>
        <p className="text-secondary text-pencil">MP4 or MOV, a minute or two. It’s read on this computer; only sampled frames go to the cloud.</p>
        <input ref={inputRef} type="file" accept="video/*" className="hidden" onChange={(e) => void onFile(e.target.files?.[0] ?? undefined)} />
        <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
          <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="min-h-11 rounded-[12px] bg-graphite px-5 font-semibold text-white disabled:opacity-50">
            {busy ? (stage === 'sampling' ? 'Reading the video…' : 'Sweeping in the cloud…') : 'Choose a walk video'}
          </button>
          <button type="button" onClick={() => void trySample()} disabled={busy} className="min-h-11 rounded-[12px] border border-hairline bg-sheet px-5 font-semibold text-graphite disabled:opacity-50">
            Try a sample walk
          </button>
        </div>
      </div>

      {error && <p className="mt-3 rounded-[12px] border border-hold-border bg-hold-card px-3 py-2 text-body text-hold-ink">{error}</p>}

      {frames.length > 0 && (
        <section className="mt-5">
          <h2 className="flex items-center gap-2 text-title font-semibold"><Film aria-hidden size={18} /> {frames.length} frames sampled</h2>
          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
            {frames.map((f, i) => (
              <img key={i} src={f.dataUrl} alt={`Frame at ${mmss(f.t)}`} className="h-14 w-auto shrink-0 rounded-[6px] border border-hairline" />
            ))}
          </div>
        </section>
      )}

      {run && (
        <section className="mt-6">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-title font-semibold">{findings.length ? `${fresh.length} to add${findings.length > fresh.length ? `, ${findings.length - fresh.length} already on the list` : ''}` : 'Nothing new found'}</h2>
            <InferencePill kind={run.kind} model={run.model} latencyMs={run.latencyMs} why={run.explain} />
            {projectId && toAdd.length > 1 && (
              <button
                type="button"
                onClick={() => void addAll()}
                disabled={addingAll}
                className="ml-auto inline-flex min-h-10 items-center gap-1 rounded-full bg-graphite px-4 text-[13px] font-semibold text-white disabled:opacity-50"
              >
                <Plus size={14} aria-hidden /> {addingAll ? 'Adding…' : `Add all ${toAdd.length}`}
              </button>
            )}
          </div>
          {run.error && <p className="mt-1 text-body text-hold-ink">{run.kind === 'queued' ? run.explain : `It didn’t go through: ${run.error}`}</p>}
          {findings.length === 0 && !run.error && <p className="mt-1 text-body text-pencil">The cloud didn’t spot any clear defects in the frames it saw.</p>}

          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {findings.map((f) => {
              const state = added[f.id];
              return (
                <li key={f.id} className={cx('flex gap-3 rounded-[14px] border p-3', f.duplicate ? 'border-hairline bg-track' : 'border-hairline bg-sheet')}>
                  {f.thumb && <img src={f.thumb} alt="" className="h-20 w-28 shrink-0 rounded-[8px] border border-hairline object-cover" />}
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-semibold">{f.title}</p>
                    <p className="mt-0.5 flex flex-wrap gap-x-2 text-secondary text-pencil">
                      <span>{TRADE_LABEL[f.trade]}</span>
                      {f.room && <span>· {f.room}</span>}
                      <span>· {SEVERITY_LABEL[f.severity]}</span>
                      <span>· at {mmss(f.t)}</span>
                    </p>
                    <div className="mt-2">
                      {f.duplicate ? (
                        <span className="inline-flex items-center gap-1 text-[13px] text-pencil"><Check size={14} aria-hidden /> Already on the list</span>
                      ) : typeof state === 'number' ? (
                        <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-tape-ink"><Check size={14} aria-hidden /> Added as #{state}</span>
                      ) : (
                        <button type="button" onClick={() => void add(f)} disabled={!projectId || state === 'adding'} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-tape-ink px-3 text-[13px] font-semibold text-white disabled:opacity-50">
                          <Plus size={14} aria-hidden /> {state === 'adding' ? 'Adding…' : 'Add to punch list'}
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {!projectId && findings.length > 0 && <p className="mt-3 text-secondary text-pencil">Sign-in isn’t available, so these can’t be saved to a project from here.</p>}
        </section>
      )}
    </div>
  );
}
