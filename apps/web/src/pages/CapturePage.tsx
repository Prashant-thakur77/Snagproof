// Capture on Chrome: walk with the laptop or tablet camera, say what's wrong, and items are drafted on this
// device by Gemini Nano (Firebase AI Logic hybrid inference). Cloud checks wait for signal.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import { disableNetwork, enableNetwork } from 'firebase/firestore';
import { Camera, Mic, MicOff, Signal, SignalZero, Square, Wand2 } from 'lucide-react';
import { firestore, loadRemoteConfig } from '../firebase/app';
import { deviceState, setPrivateSite, setRemoteConfig, setSimulateOffline, subscribeDevice } from '../ai/device';
import { onDeviceStatus, prepareOnDeviceModel } from '../ai/hybrid';
import { ensureOwnProject } from '../api/firebase';
import { FrameBuffer } from '../features/capture/frames';
import { FingertipTracker, loadHandLandmarker } from '../features/capture/pointing';
import { installOnDeviceSpeech, Listener, onDeviceSpeechStatus } from '../features/capture/speech';
import { WalkSession, type CapturedItem, type Recheck } from '../features/capture/session';
import { InferencePill } from '../components/InferencePill';
import { TapeTab } from '../components/TapeTab';
import { TRADE_LABEL, SEVERITY_LABEL } from '../api/types';
import { cx } from '../lib/cx';

const ROOMS = ['Kitchen', 'Bathroom', 'Bedroom', 'Hallway', 'Living room'];

function useDevice() {
  return useSyncExternalStore(subscribeDevice, () => JSON.stringify(deviceState()));
}

function ItemCard({ item, projectId }: { item: CapturedItem; projectId: string }) {
  const d = item.draft;
  return (
    <article className="flex gap-3 rounded-[14px] border border-hairline bg-sheet p-3" aria-live="polite">
      <div className="relative h-[90px] w-[120px] shrink-0 overflow-hidden rounded-[10px] bg-track">
        {item.frame ? <img src={item.frame.dataUrl} alt={`Photo for item ${item.number}`} className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-secondary text-pencil">No photo</span>}
        <TapeTab number={item.number} size="sm" className="absolute -left-1 -top-1" badge={item.status === 'needs_review' ? 'hold' : null} />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="text-row font-semibold text-graphite">{d ? d.title : 'Drafting…'}</h3>
        {d && (
          <p className="text-secondary text-pencil">
            {TRADE_LABEL[d.trade]}. {d.room ?? 'No room'}. {SEVERITY_LABEL[d.severity]}.
          </p>
        )}
        <p className="mt-0.5 line-clamp-1 text-secondary italic text-pencil">“{item.quote}”</p>
        {item.status === 'needs_review' && item.reviewReason && <p className="mt-1 text-secondary text-hold-ink">Needs a look: {item.reviewReason}</p>}
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="sr-only">Drafted:</span>
          <InferencePill kind={item.drafted.kind} model={item.drafted.model} latencyMs={item.drafted.latencyMs} why={item.drafted.why} />
          <InferencePill kind={item.verify.kind} model={item.verify.kind === 'in_cloud' ? (item.verify.ok ? 'checked' : 'flagged') : undefined} why={item.verify.why ?? item.verify.note ?? undefined} />
        </div>
        <Link to={`/items/${encodeURIComponent(`${projectId}~${item.id}`)}`} className="mt-1 inline-block text-secondary text-tape-ink underline">
          Open item
        </Link>
      </div>
    </article>
  );
}

function RecheckCard({ rc }: { rc: Recheck }) {
  const caught = rc.decision?.note?.startsWith('Marked fixed on the re-walk');
  const signed = rc.decision?.decision === 'signed_off';
  return (
    <article className={cx('rounded-[14px] border bg-sheet p-3', caught ? 'border-[#D23E47]' : 'border-hairline')} aria-live="polite">
      <div className="flex items-center gap-2">
        {rc.item ? <TapeTab number={rc.item.number} size="sm" badge={signed ? 'signed' : caught ? 'hold' : null} /> : null}
        <h3 className="text-row font-semibold">{rc.item ? rc.item.title : 'Matching…'}</h3>
      </div>
      <p className="mt-1 text-secondary italic text-pencil">“{rc.quote}”</p>
      <p className="text-secondary text-pencil">Said: {rc.claimed === 'fixed' ? 'fixed' : rc.claimed === 'not_fixed' ? 'not fixed' : 'unclear'}</p>
      {(rc.before || rc.after) && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <figure>
            {rc.before ? <img src={rc.before} alt="First walk" className="aspect-[4/3] w-full rounded-[10px] object-cover" /> : <div className="aspect-[4/3] rounded-[10px] bg-track" />}
            <figcaption className="text-[12px] text-pencil">First walk</figcaption>
          </figure>
          <figure>
            {rc.after ? <img src={rc.after.dataUrl} alt="Re-walk" className={cx('aspect-[4/3] w-full rounded-[10px] object-cover', caught && 'ring-4 ring-[#D23E47]')} /> : <div className="aspect-[4/3] rounded-[10px] bg-track" />}
            <figcaption className="text-[12px] text-pencil">Re-walk</figcaption>
          </figure>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <InferencePill kind={rc.match.kind} model={rc.match.model} latencyMs={rc.match.latencyMs} why={`Matched to an open item. ${rc.match.why ?? ''}`} />
        {rc.look.kind !== 'skipped' && <InferencePill kind={rc.look.kind} model={rc.look.model} latencyMs={rc.look.latencyMs} why={`Before/after photo check. ${rc.look.why ?? ''}`} />}
        {rc.confirm.kind !== 'skipped' && <InferencePill kind={rc.confirm.kind} model={rc.confirm.model} latencyMs={rc.confirm.latencyMs} why="Second check before signing off" />}
      </div>
      {rc.decision && (
        <p className={cx('mt-2 text-body font-semibold', caught ? 'text-[#B71824]' : signed ? 'text-signed-ink' : 'text-graphite')}>
          {caught ? <><s>Fixed</s> {rc.decision.note}</> : rc.decision.note}
        </p>
      )}
      {rc.look.note && <p className="text-secondary text-pencil">Photo check: {rc.look.note}</p>}
    </article>
  );
}

export default function CapturePage() {
  const device = JSON.parse(useDevice()) as ReturnType<typeof deviceState>;
  const videoRef = useRef<HTMLVideoElement>(null);
  const frames = useRef<FrameBuffer | null>(null);
  const tracker = useRef<FingertipTracker | null>(null);
  const [tip, setTip] = useState<{ x: number; y: number; pointing: boolean } | null>(null);
  const [pointingReady, setPointingReady] = useState<'loading' | 'ready' | 'off'>('loading');
  const listener = useRef<Listener | null>(null);
  const session = useRef<WalkSession | null>(null);
  const timer = useRef<number | null>(null);
  const [, force] = useState(0);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nano, setNano] = useState('checking');
  const [nanoProgress, setNanoProgress] = useState<number | null>(null);
  const [speech, setSpeech] = useState('checking');
  const [partial, setPartial] = useState('');
  const [recording, setRecording] = useState(false);
  const [typed, setTyped] = useState('');
  const [speechMode, setSpeechMode] = useState<string>('none');
  const [walkKind, setWalkKind] = useState<'initial' | 'rewalk'>('initial');

  useEffect(() => {
    void loadRemoteConfig().then(setRemoteConfig);
    void onDeviceStatus(true).then(setNano);
    void onDeviceSpeechStatus().then(setSpeech);
    ensureOwnProject()
      .then(setProjectId)
      .catch((err) => {
        // Sign-in isn't available (or the project can't be created): capture still works, items stay here.
        console.warn('[snagproof] project setup failed:', err?.code ?? '', err?.message ?? err);
        setProjectId('local-only');
        setError('Sign-in isn’t available right now, so this walk stays on this computer. Drafting still works.');
      });
  }, []);

  // When signal returns, run the queued cloud checks.
  useEffect(() => {
    if (device.connectivity !== 'offline') void session.current?.drain();
  }, [device.connectivity]);

  const startCamera = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false });
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      await videoRef.current.play().catch(() => {});
    }
  }, []);

  const pick = useCallback((from: number, to: number) => frames.current?.best(from, to) ?? null, []);
  const pointAt = useCallback((from: number, to: number) => tracker.current?.holdFor(from, to) ?? null, []);

  // Hand landmarks in the browser (MediaPipe, WebAssembly): a held fingertip marks the spot.
  useEffect(() => {
    let alive = true;
    void loadHandLandmarker().then((lm) => {
      if (!alive) return;
      if (lm) tracker.current = new FingertipTracker(lm);
      setPointingReady(lm ? 'ready' : 'off');
    });
    return () => {
      alive = false;
    };
  }, []);

  async function start() {
    if (!projectId) return;
    setError(null);
    try {
      await startCamera();
    } catch {
      setError('Camera unavailable. Items will be drafted without photos.');
    }
    frames.current = new FrameBuffer();
    const s = new WalkSession(projectId, ROOMS, device.privateSite, walkKind);
    session.current = s;
    s.subscribe(() => force((n) => n + 1));
    await s.begin().catch(() => {});
    timer.current = window.setInterval(() => {
      if (videoRef.current && frames.current && session.current) frames.current.grab(videoRef.current, session.current.now());
    }, 250);
    const track = () => {
      if (!session.current || session.current !== s) return;
      if (videoRef.current && tracker.current) {
        try {
          const t = tracker.current.detect(videoRef.current, s.now());
          setTip(t ? { x: t.x, y: t.y, pointing: t.pointing } : null);
        } catch {
          /* a dropped frame */
        }
      }
      window.setTimeout(track, 100);
    };
    track();
    const l = new Listener(
      {
        onPartial: setPartial,
        onFinal: (text, a, b) => void s.onSentence(text, a, b, pick, pointAt),
        onError: (m) => setError(m === 'network' ? 'Speech needs a connection on this computer. Type instead, or install on-device speech.' : `Microphone: ${m}`),
      },
      () => s.now(),
    );
    listener.current = l;
    setSpeechMode(await l.start());
    setRecording(true);
  }

  async function stop() {
    listener.current?.stop();
    if (timer.current) window.clearInterval(timer.current);
    (videoRef.current?.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    await session.current?.end();
    setRecording(false);
  }

  async function toggleSignal() {
    const off = !device.simulateOffline;
    setSimulateOffline(off);
    try {
      if (off) await disableNetwork(firestore());
      else await enableNetwork(firestore());
    } catch {
      /* ignore */
    }
  }

  function submitTyped(e: React.FormEvent) {
    e.preventDefault();
    const s = session.current;
    if (!s || !typed.trim()) return;
    const t = s.now();
    void s.onSentence(typed.trim(), Math.max(0, t - 2500), t, pick, pointAt);
    setTyped('');
  }

  const s = session.current;
  const offline = device.connectivity === 'offline';
  const onDeviceCount = s?.items.filter((i) => i.drafted.kind === 'on_device').length ?? 0;

  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-10 pt-[calc(var(--sat)+16px)] text-graphite">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="font-expanded text-display font-semibold">Capture a walk</h1>
        <span className={cx('inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium', offline ? 'border-hold-border bg-hold-card text-hold-ink' : 'border-hairline bg-sheet text-graphite')} role="status">
          {offline ? <SignalZero size={16} aria-hidden /> : <Signal size={16} aria-hidden />}
          {offline ? 'No signal' : 'Online'}
          {s && s.pendingCloud > 0 && <span>{`, ${s.pendingCloud} ${s.pendingCloud === 1 ? 'check' : 'checks'} ${offline ? 'waiting for signal' : 'running'}`}</span>}
        </span>
        <button type="button" onClick={toggleSignal} className="min-h-11 rounded-[12px] border border-hairline bg-sheet px-3 text-body font-medium" aria-pressed={device.simulateOffline}>
          {device.simulateOffline ? 'Turn signal back on' : 'Simulate no signal'}
        </button>
        <button
          type="button"
          onClick={() => setPrivateSite(!device.privateSite)}
          className={cx('min-h-11 rounded-[12px] border px-3 text-body font-medium', device.privateSite ? 'border-graphite bg-graphite text-white' : 'border-hairline bg-sheet')}
          aria-pressed={device.privateSite}
          title="Private site: the words of this walk stay on this device. Sorting and drafting run only on the device (or by rules); photo checks still go to the cloud."
        >
          {device.privateSite ? 'Private site: on' : 'Private site'}
        </button>
        <Link to="/sweep" className="ml-auto text-body text-tape-ink underline">Video sweep</Link>
        <Link to="/console" className="text-body text-tape-ink underline">Hybrid Console</Link>
        <Link to="/app" className="text-body text-tape-ink underline">Punch list</Link>
      </header>

      <p className="mt-2 max-w-[70ch] text-body text-pencil">
        Point the camera at each problem and say what’s wrong. Gemini Nano drafts each item on this computer, even with no signal; the cloud checks it against the photo when signal returns.
      </p>

      <section className="mt-3 flex flex-wrap gap-2" aria-label="On-device readiness">
        <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-hairline bg-sheet px-3 text-[13px]">
          <Wand2 size={14} aria-hidden /> Gemini Nano: {nanoProgress != null ? `downloading ${Math.round(nanoProgress * 100)}%` : nano}
        </span>
        {nano !== 'available' && nano !== 'unavailable' && (
          <button
            type="button"
            className="min-h-8 rounded-full bg-tape-ink px-3 text-[13px] font-semibold text-white"
            onClick={async () => {
              setNanoProgress(0);
              try {
                setNano(await prepareOnDeviceModel(setNanoProgress));
              } catch (e) {
                setError(`Couldn't prepare Gemini Nano: ${e instanceof Error ? e.message : String(e)}`);
              }
              setNanoProgress(null);
            }}
          >
            Download the on-device model
          </button>
        )}
        {nano === 'unavailable' && <span className="text-[13px] text-pencil">This computer can’t run Gemini Nano, so drafting uses the cloud (and rules with no signal).</span>}
        <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-hairline bg-sheet px-3 text-[13px]">
          <Mic size={14} aria-hidden /> On-device speech: {speech}
        </span>
        <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-hairline bg-sheet px-3 text-[13px]">
          Pointing: {pointingReady === 'ready' ? 'hand tracking on (point and hold)' : pointingReady === 'loading' ? 'loading' : 'off'}
        </span>
        {speech === 'downloadable' && (
          <button type="button" className="min-h-8 rounded-full border border-hairline bg-sheet px-3 text-[13px] font-semibold" onClick={async () => setSpeech((await installOnDeviceSpeech()) ? 'available' : speech)}>
            Install on-device speech
          </button>
        )}
      </section>

      {error && <p role="alert" className="mt-3 rounded-[12px] border border-hold-border bg-hold-card p-3 text-body text-hold-ink">{error}</p>}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-label="Camera">
          <div className="relative aspect-[4/3] overflow-hidden rounded-[14px] bg-night">
            <video ref={videoRef} className="h-full w-full object-cover" muted playsInline aria-label="Camera preview" />
            {!recording && (
              <div className="absolute inset-0 grid place-items-center text-night-text">
                <Camera size={40} aria-hidden />
              </div>
            )}
            {s?.room && <span className="absolute left-3 top-3 rounded-full bg-sheet/90 px-3 py-1 text-[13px] font-semibold">{s.room}</span>}
            {recording && tip && (
              <span
                aria-hidden
                className="pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white"
                style={{ left: `${tip.x * 100}%`, top: `${tip.y * 100}%`, background: tip.pointing ? '#1A57AD' : 'transparent' }}
              />
            )}
            {partial && <p className="absolute inset-x-3 bottom-3 rounded-[10px] bg-night/80 p-2 text-body text-night-text">{partial}</p>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="This walk is">
            {(['initial', 'rewalk'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={walkKind === k}
                disabled={recording}
                onClick={() => setWalkKind(k)}
                className={cx('min-h-11 rounded-full border px-4 text-body font-medium', walkKind === k ? 'border-graphite bg-graphite text-white' : 'border-hairline bg-sheet')}
              >
                {k === 'initial' ? 'First walk' : 'Re-walk: check fixes'}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {!recording ? (
              <button type="button" disabled={!projectId} onClick={start} className="inline-flex min-h-16 items-center gap-2 rounded-[14px] bg-tape px-6 text-card font-semibold text-white disabled:opacity-50">
                <Mic aria-hidden /> Start walk
              </button>
            ) : (
              <button type="button" onClick={stop} className="inline-flex min-h-16 items-center gap-2 rounded-[14px] bg-graphite px-6 text-card font-semibold text-white">
                <Square aria-hidden /> Finish walk
              </button>
            )}
            <span className="text-secondary text-pencil">
              {recording ? (speechMode === 'on_device' ? 'Listening on this device.' : speechMode === 'cloud' ? 'Listening (Chrome speech service).' : <span className="inline-flex items-center gap-1"><MicOff size={14} aria-hidden /> No speech recognizer: type below.</span>) : 'Rooms: say the room as you enter it.'}
            </span>
          </div>
          <form onSubmit={submitTyped} className="mt-3 flex gap-2">
            <label className="sr-only" htmlFor="typed">Say it or type it</label>
            <input id="typed" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={!recording} placeholder={recording ? 'Or type what’s wrong, e.g. “Hallway, outlet cover cracked”' : 'Start the walk first'} className="min-h-12 flex-1 rounded-[12px] border border-hairline bg-sheet px-3 text-body" />
            <button type="submit" disabled={!recording || !typed.trim()} className="min-h-12 rounded-[12px] bg-tape-ink px-4 font-semibold text-white disabled:opacity-50">Add</button>
          </form>
          {s && s.turns.length > 0 && (
            <ol className="mt-4 space-y-1" aria-label="What was said">
              {s.turns.slice(-6).map((t) => (
                <li key={t.idx} className="flex flex-wrap items-center gap-2 text-secondary">
                  <span className={cx(t.label?.kind === 'defect' ? 'font-semibold text-graphite' : 'text-pencil')}>“{t.text}”</span>
                  {t.label && <span className="text-pencil">{t.label.kind === 'location' ? `Room: ${t.label.room}` : t.label.kind}</span>}
                  <InferencePill kind={t.step.kind} latencyMs={t.step.latencyMs} why={t.step.why} />
                </li>
              ))}
            </ol>
          )}
        </section>

        <section aria-label="Items drafted on this walk">
          {s?.isRewalk && (
            <div className="mb-4">
              <h2 className="text-title font-semibold">Re-walk checks</h2>
              <p className="text-secondary text-pencil">
                {s.openItems.length} open {s.openItems.length === 1 ? 'item' : 'items'} to check. At each one, name it and say whether it’s fixed; a “fixed” is checked against the first-walk photo.
              </p>
              <div className="mt-2 space-y-2">
                {s.rechecks.map((rc) => (
                  <RecheckCard key={rc.key} rc={rc} />
                ))}
              </div>
            </div>
          )}
          <h2 className="text-title font-semibold">
            {s ? `${s.items.length} ${s.items.length === 1 ? 'item' : 'items'}` : 'Items appear here as you speak'}
          </h2>
          {s && s.items.length > 0 && (
            <p className="text-secondary text-pencil">
              {onDeviceCount} of {s.items.length} drafted on this device.
            </p>
          )}
          <div className="mt-3 space-y-2">
            {s?.items.map((i) => <ItemCard key={i.id} item={i} projectId={s.projectId} />)}
          </div>
        </section>
      </div>
    </div>
  );
}
