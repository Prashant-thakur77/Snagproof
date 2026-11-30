// /console: the Hybrid Console. Every AI task, routed live by the real Smart Router from this device's state,
// with switches to change that state, and a log of every call this session made (where it ran, model, latency,
// cost). Changes made in Remote Config arrive here in real time.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import { Cloud, Cpu, ListChecks, Shield, Wand2, Wifi, WifiOff } from 'lucide-react';
import { InferenceMode } from 'firebase/ai';
import { deviceState, setOverride, setPrivateSite, setRemoteConfig, setSimulateOffline, subscribeDevice } from '../ai/device';
import { route, type RouteDecision, type TaskId } from '../ai/router';
import { onDeviceStatus, prepareOnDeviceModel, runTask } from '../ai/hybrid';
import { sessionCalls, subscribeCalls } from '../ai/log';
import { ItemDraftSchema, t2Prompt, type ItemDraft } from '../ai/prompts';
import { loadRemoteConfig, usingDebugAppCheck } from '../firebase/app';
import { InferencePill, type InferenceKind } from '../components/InferencePill';
import { cx } from '../lib/cx';

const TASKS: { id: TaskId; name: string; images: number; video?: boolean; audio?: boolean; tokens: number }[] = [
  { id: 'T1', name: 'Sort each sentence (defect, room, “it’s fixed”)', images: 0, tokens: 700 },
  { id: 'T2', name: 'Draft the punch item from words and the photo', images: 1, tokens: 1300 },
  { id: 'T3', name: 'Photo pre-check (can only flag)', images: 1, tokens: 500 },
  { id: 'T4', name: 'Verify item against photo and quote', images: 1, tokens: 900 },
  { id: 'T6', name: 'Re-walk: match a claim to an open item', images: 0, tokens: 1200 },
  { id: 'T7', name: 'Re-walk: before/after, is it still there?', images: 2, tokens: 600 },
  { id: 'T8', name: 'Second look before any sign-off', images: 2, tokens: 600 },
  { id: 'T9', name: 'Owner update', images: 0, tokens: 2500 },
  { id: 'T10', name: 'Trade message', images: 0, tokens: 300 },
  { id: 'T11', name: 'Find punch items in text (extension)', images: 0, tokens: 3000 },
  { id: 'T13', name: 'Ask the punch list in plain language', images: 0, tokens: 1500 },
  { id: 'T14', name: 'Draft a reply to a GC or owner (extension)', images: 0, tokens: 900 },
  { id: 'T0b', name: 'Transcribe audio when on-device speech can’t', images: 0, audio: true, tokens: 2000 },
  { id: 'T12', name: 'Whole-walk video sweep', images: 0, video: true, tokens: 8000 },
];

const kindOf = (d: RouteDecision, modelReady: boolean): InferenceKind => {
  if (d.action === 'queue') return d.reason === 'PRIVATE_SITE' ? 'held' : 'queued';
  if (d.action === 'fallback_rules') return 'rules';
  if (d.action === 'skip') return 'skipped';
  if (d.mode === InferenceMode.ONLY_ON_DEVICE || d.action === 'chunk') return 'on_device';
  if (d.mode === InferenceMode.PREFER_ON_DEVICE) return modelReady ? 'on_device' : 'in_cloud';
  return 'in_cloud';
};

function useStore<T>(subscribe: (fn: () => void) => () => void, read: () => T): T {
  return useSyncExternalStore(subscribe, read);
}

function Toggle({ label, on, onChange, hint }: { label: string; on: boolean; onChange: (v: boolean) => void; hint: string }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-[12px] border border-hairline bg-sheet px-3 py-2">
      <span>
        <span className="block text-body font-semibold">{label}</span>
        <span className="block text-secondary text-pencil">{hint}</span>
      </span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} className="size-6 accent-[#1A57AD]" />
    </label>
  );
}

export default function ConsolePage() {
  const device = JSON.parse(useStore(subscribeDevice, () => JSON.stringify(deviceState()))) as ReturnType<typeof deviceState>;
  const callsVersion = useStore(subscribeCalls, () => sessionCalls().length);
  const calls = sessionCalls();
  const [nano, setNano] = useState('checking');
  const [progress, setProgress] = useState<number | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    void loadRemoteConfig().then(setRemoteConfig);
    void onDeviceStatus(true).then(setNano);
  }, []);

  const modelReady = nano === 'available';
  const decisions = TASKS.map((t) => ({
    task: t,
    d: route({
      task: t.id,
      platform: 'web',
      connectivity: device.connectivity,
      batteryPct: device.batteryPct,
      lowPower: false,
      model: modelReady ? 'available' : (nano as 'downloadable' | 'unavailable'),
      needs: { images: t.images, audio: Boolean(t.audio), video: Boolean(t.video), tools: false },
      estTokens: t.tokens + t.images * 1200,
      privacyStrict: device.privateSite,
      rc: device.rc,
    }),
  }));
  const onDeviceNow = decisions.filter((x) => kindOf(x.d, modelReady) === 'on_device').length;
  const done = calls.filter((c) => c.ok);
  const onDeviceCalls = done.filter((c) => c.inferenceSource === 'on_device').length;
  const cloudCost = done.reduce((s, c) => s + c.costUsd, 0);
  const offline = device.connectivity === 'offline';

  return (
    <div className="mx-auto max-w-[1180px] px-4 pb-12 pt-[calc(var(--sat)+16px)] text-graphite" data-calls={callsVersion}>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="font-expanded text-display font-semibold">Hybrid Console</h1>
        <Link to="/app" className="ml-auto text-body text-tape-ink underline">Punch list</Link>
        <Link to="/capture" className="text-body text-tape-ink underline">Capture</Link>
      </header>
      <p className="mt-2 max-w-[75ch] text-body text-pencil">
        Every AI task in Snagproof goes through Firebase AI Logic. The Smart Router decides, task by task, whether Gemini Nano runs it on this
        device or Gemini runs it in the cloud. Change the device’s situation below and watch the decisions change; every real call this
        session made is listed at the bottom.
      </p>

      <section className="mt-4 grid gap-3 md:grid-cols-4" aria-label="This device">
        <div className="rounded-[14px] border border-hairline bg-sheet p-3">
          <p className="text-secondary text-pencil">Signal</p>
          <p className="mt-1 flex items-center gap-2 text-card font-semibold">{offline ? <WifiOff aria-hidden /> : <Wifi aria-hidden />}{offline ? 'No signal' : 'Online'}</p>
        </div>
        <div className="rounded-[14px] border border-hairline bg-sheet p-3">
          <p className="text-secondary text-pencil">Gemini Nano on this device</p>
          <p className="mt-1 flex items-center gap-2 text-card font-semibold"><Wand2 aria-hidden />{progress != null ? `Downloading ${Math.round(progress * 100)}%` : nano}</p>
          {nano !== 'available' && nano !== 'unavailable' && nano !== 'checking' && (
            <button
              type="button"
              className="mt-2 min-h-10 rounded-full bg-tape-ink px-3 text-[13px] font-semibold text-white"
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
        </div>
        <div className="rounded-[14px] border border-hairline bg-sheet p-3">
          <p className="text-secondary text-pencil">App Check</p>
          <p className="mt-1 flex items-center gap-2 text-card font-semibold"><Shield aria-hidden />{usingDebugAppCheck() ? 'Debug token' : 'reCAPTCHA Enterprise'}</p>
          <p className="text-secondary text-pencil">Limited-use tokens on every AI call</p>
        </div>
        <div className="rounded-[14px] border border-hairline bg-sheet p-3">
          <p className="text-secondary text-pencil">Right now</p>
          <p className="mt-1 text-card font-semibold">{onDeviceNow} of {TASKS.length} tasks on the device</p>
          <p className="text-secondary text-pencil">Battery {device.batteryPct}%</p>
        </div>
      </section>

      <section className="mt-3 grid gap-2 md:grid-cols-4" aria-label="Change the situation">
        <Toggle label="No signal" hint="Simulate a basement" on={device.simulateOffline} onChange={setSimulateOffline} />
        <Toggle label="Private site" hint="Keep the words on this device" on={device.privateSite} onChange={setPrivateSite} />
        <Toggle label="Force cloud" hint="The A/B switch the eval uses" on={device.rc.router_force_cloud === 'true'} onChange={(v) => setOverride('router_force_cloud', v)} />
        <Toggle label="Force on-device" hint="Only Gemini Nano, or rules" on={device.rc.router_force_on_device === 'true'} onChange={(v) => setOverride('router_force_on_device', v)} />
      </section>

      <section className="mt-5" aria-label="Where each task runs now">
        <h2 className="text-title font-semibold">Where each task runs now</h2>
        <p className="text-secondary text-pencil">Decided by the same router function the app uses, from Remote Config and this device’s state.</p>
        <div className="mt-2 overflow-x-auto rounded-[14px] border border-hairline bg-sheet">
          <table className="w-full text-left text-body">
            <thead className="text-secondary text-pencil">
              <tr>
                <th className="px-3 py-2 font-medium">Task</th>
                <th className="px-3 py-2 font-medium">Where</th>
                <th className="px-3 py-2 font-medium">Mode</th>
                <th className="px-3 py-2 font-medium">Why</th>
              </tr>
            </thead>
            <tbody>
              {decisions.map(({ task, d }) => (
                <tr key={task.id} className="border-t border-hairline">
                  <td className="px-3 py-2"><span className="font-mono text-[13px] text-pencil">{task.id}</span> {task.name}</td>
                  <td className="px-3 py-2"><InferencePill kind={kindOf(d, modelReady)} /></td>
                  <td className="px-3 py-2 font-mono text-[13px]">{d.mode ?? d.action}</td>
                  <td className="px-3 py-2 text-secondary">{d.explain}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-5" aria-label="Calls this session">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-title font-semibold">Calls this session</h2>
          <button
            type="button"
            disabled={testing}
            className="min-h-11 rounded-[12px] bg-graphite px-4 font-semibold text-white disabled:opacity-50"
            onClick={async () => {
              setTesting(true);
              await runTask<ItemDraft>({
                task: 'T2',
                prompt: t2Prompt({ quote: 'hallway, the outlet cover is cracked and loose', defect: 'outlet cover cracked and loose', room: 'Hallway', rooms: ['Kitchen', 'Bathroom', 'Bedroom', 'Hallway', 'Living room'], pointed: false, hasPhoto: false }),
                schema: ItemDraftSchema,
              });
              setTesting(false);
            }}
          >
            {testing ? 'Running…' : 'Run a test call (T2)'}
          </button>
        </div>
        <p className="mt-1 text-secondary text-pencil">
          {done.length
            ? `${done.length} ${done.length === 1 ? 'call' : 'calls'}: ${onDeviceCalls} on this device, ${done.length - onDeviceCalls} elsewhere. Cloud cost about $${cloudCost.toFixed(4)}; calls on the device cost nothing.`
            : 'No calls yet. Run a test call, or capture a walk.'}
        </p>
        {calls.length > 0 && (
          <ul className="mt-2 divide-y divide-hairline rounded-[14px] border border-hairline bg-sheet">
            {[...calls].reverse().slice(0, 30).map((c, i) => (
              <li key={`${c.at}-${i}`} className="flex flex-wrap items-center gap-2 px-3 py-2 text-body">
                <span className="font-mono text-[13px] text-pencil">{c.task}</span>
                {c.inferenceSource === 'on_device' ? <Cpu aria-hidden size={16} /> : c.inferenceSource === 'in_cloud' ? <Cloud aria-hidden size={16} /> : <ListChecks aria-hidden size={16} />}
                <span className={cx('font-semibold', !c.ok && 'text-safety')}>{c.inferenceSource === 'on_device' ? 'On device' : c.inferenceSource === 'in_cloud' ? 'Cloud' : 'Rules'}</span>
                <span className="text-pencil">{c.model}</span>
                <span className="ml-auto font-mono text-[13px]">{Math.round(c.latencyMs)} ms{c.costUsd ? ` · $${c.costUsd.toFixed(5)}` : ''}</span>
                <span className="basis-full text-secondary text-pencil">{c.ok ? c.routerExplain : `Failed: ${c.error}`}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
