// /eval: runs the labelled walks through the same hybrid tasks the app uses (T1 sort each sentence, T2 draft
// each item) in one routing mode, and offers the results as JSON for eval/score.py. Same items in every mode,
// so the only thing that changes between runs is where the model runs.
import { useState } from 'react';
import { loadRemoteConfig } from '../firebase/app';
import { setOverride, setRemoteConfig } from '../ai/device';
import { onDeviceStatus, runTask } from '../ai/hybrid';
import { classifyByRules, ItemDraftSchema, t1Prompt, t2Prompt, TurnLabelSchema, type ItemDraft, type TurnLabel } from '../ai/prompts';

type Mode = 'hybrid' | 'cloud' | 'on_device' | 'rules';

interface EvalSet {
  walks: { walk: string; kind: 'initial' | 'rewalk'; rooms: string[]; turns: { idx: number; start_s: number; end_s: number; text: string }[] }[];
}

export interface EvalRecord {
  walk: string;
  task: 'T1' | 'T2';
  turn_idx: number;
  t: number;
  text: string;
  output: unknown;
  inference_source: string;
  model: string;
  latency_ms: number;
  router: string;
  ok: boolean;
}

declare global {
  interface Window {
    __evalResult?: { mode: Mode; nano: string; ua: string; startedAt: string; records: EvalRecord[] };
  }
}

export async function runEval(mode: Mode, onProgress: (n: number) => void) {
  setRemoteConfig(await loadRemoteConfig());
  setOverride('router_force_cloud', mode === 'cloud');
  setOverride('router_force_on_device', mode === 'on_device');
  const nano = await onDeviceStatus(false);
  const set = (await (await fetch('/eval/eval-set.json')).json()) as EvalSet;
  const records: EvalRecord[] = [];
  for (const w of set.walks) {
    let room: string | null = null;
    let prev: string | null = null;
    for (const turn of w.turns) {
      const rules = () => classifyByRules(turn.text, w.rooms, w.kind === 'rewalk');
      let label: TurnLabel;
      if (mode === 'rules') {
        label = rules();
        records.push({ walk: w.walk, task: 'T1', turn_idx: turn.idx, t: turn.start_s, text: turn.text, output: label, inference_source: 'rules', model: 'rules', latency_ms: 0, router: 'rules baseline', ok: true });
      } else {
        const r = await runTask<TurnLabel>({ task: 'T1', prompt: t1Prompt({ rewalk: w.kind === 'rewalk', rooms: w.rooms, room, prev, text: turn.text }), schema: TurnLabelSchema, rules });
        label = r.data ?? rules();
        records.push({ walk: w.walk, task: 'T1', turn_idx: turn.idx, t: turn.start_s, text: turn.text, output: label, inference_source: r.inferenceSource, model: r.model, latency_ms: Math.round(r.latencyMs), router: r.decision.explain, ok: !r.error });
      }
      prev = turn.text;
      if (label.room) room = w.rooms.find((x) => x.toLowerCase() === label.room!.toLowerCase()) ?? label.room;
      if (label.kind === 'defect' && w.kind === 'initial') {
        for (const defect of label.defects.length ? label.defects : [turn.text]) {
          if (mode === 'rules') {
            const d: ItemDraft = { title: defect.slice(0, 60), description: turn.text, location_detail: null, action: 'Review and fix', trade: 'general', severity: 'cosmetic', room, confidence: 0.3 };
            records.push({ walk: w.walk, task: 'T2', turn_idx: turn.idx, t: turn.start_s, text: turn.text, output: d, inference_source: 'rules', model: 'rules', latency_ms: 0, router: 'rules baseline', ok: true });
            continue;
          }
          const r = await runTask<ItemDraft>({ task: 'T2', prompt: t2Prompt({ quote: turn.text, defect, room, rooms: w.rooms, pointed: false, hasPhoto: false }), schema: ItemDraftSchema });
          records.push({ walk: w.walk, task: 'T2', turn_idx: turn.idx, t: turn.start_s, text: turn.text, output: r.data, inference_source: r.inferenceSource, model: r.model, latency_ms: Math.round(r.latencyMs), router: r.decision.explain, ok: Boolean(r.data) });
        }
      }
      onProgress(records.length);
    }
  }
  setOverride('router_force_cloud', false);
  setOverride('router_force_on_device', false);
  const result = { mode, nano, ua: navigator.userAgent, startedAt: new Date().toISOString(), records };
  window.__evalResult = result;
  return result;
}

export default function EvalPage() {
  const [status, setStatus] = useState('Pick a mode. Each run uses the same 30 labelled sentences.');
  const [result, setResult] = useState<Window['__evalResult'] | null>(null);

  async function run(mode: Mode) {
    setResult(null);
    setStatus(`Running ${mode}…`);
    try {
      const r = await runEval(mode, (n) => setStatus(`Running ${mode}: ${n} calls`));
      setResult(r);
      const onDevice = r.records.filter((x) => x.inference_source === 'on_device').length;
      setStatus(`Done: ${r.records.length} calls, ${onDevice} on this device. Gemini Nano: ${r.nano}.`);
    } catch (e) {
      setStatus(`Stopped: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  function download() {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `snagproof-eval-${result.mode}-${result.startedAt.slice(0, 19).replace(/[:T]/g, '-')}.json`;
    a.click();
  }

  return (
    <main className="mx-auto max-w-[720px] p-6 text-graphite">
      <h1 className="text-title font-semibold">Eval: same items, different routing</h1>
      <p className="mt-2 text-body text-pencil">Runs the labelled walks through sentence sorting (T1) and item drafting (T2). Download the JSON and score it with eval/score.py.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {(['hybrid', 'on_device', 'cloud', 'rules'] as Mode[]).map((m) => (
          <button key={m} type="button" data-testid={`run-${m}`} onClick={() => void run(m)} className="min-h-11 rounded-[12px] border border-hairline bg-sheet px-4 font-semibold">
            {m === 'hybrid' ? 'Hybrid (router decides)' : m === 'on_device' ? 'On device only' : m === 'cloud' ? 'Cloud only' : 'Rules only (no AI)'}
          </button>
        ))}
      </div>
      <p className="mt-4 text-body" data-testid="eval-status" role="status">{status}</p>
      {result && (
        <button type="button" onClick={download} data-testid="download" className="mt-3 min-h-11 rounded-[12px] bg-tape-ink px-4 font-semibold text-white">
          Download results
        </button>
      )}
    </main>
  );
}
