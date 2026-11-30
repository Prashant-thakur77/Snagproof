// /check: one real Firebase AI Logic call, with where it ran. Used for setup checks and by judges.
import { useEffect, useState } from 'react';
import { loadRemoteConfig, usingDebugAppCheck } from '../firebase/app';
import { setRemoteConfig } from '../ai/device';
import { onDeviceStatus, prepareOnDeviceModel, runTask, type TaskResult } from '../ai/hybrid';
import { ItemDraftSchema, t2Prompt, type ItemDraft } from '../ai/prompts';

export default function AiCheckPage() {
  const [status, setStatus] = useState<string>('Checking…');
  const [result, setResult] = useState<TaskResult<ItemDraft> | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setRemoteConfig(await loadRemoteConfig());
      const nano = await onDeviceStatus(false);
      if (cancelled) return;
      setStatus(`Gemini Nano on this browser: ${nano}. App Check: ${usingDebugAppCheck() ? 'debug token' : 'reCAPTCHA Enterprise'}.`);
      const r = await runTask<ItemDraft>({
        task: 'T2',
        prompt: t2Prompt({
          quote: 'hallway, the outlet cover is cracked and loose',
          defect: 'outlet cover cracked and loose',
          room: 'Hallway',
          rooms: ['Kitchen', 'Bathroom', 'Bedroom', 'Hallway', 'Living room'],
          pointed: false,
          hasPhoto: false,
        }),
        schema: ItemDraftSchema,
      });
      if (!cancelled) setResult(r);
    })().catch((e) => setStatus(`Failed: ${e instanceof Error ? e.message : String(e)}`));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="mx-auto max-w-[640px] p-6 text-graphite">
      <h1 className="text-title font-semibold">Firebase AI Logic check</h1>
      <p className="mt-2 text-body" data-testid="status">{status}</p>
      <button
        type="button"
        data-testid="prepare"
        className="mt-4 min-h-11 rounded-[12px] bg-tape-ink px-4 font-semibold text-white"
        onClick={async () => {
          setStatus('Downloading Gemini Nano… 0%');
          try {
            const s = await prepareOnDeviceModel((p) => setStatus(`Downloading Gemini Nano… ${Math.round(p * 100)}%`));
            setStatus(`Gemini Nano on this browser: ${s}.`);
          } catch (e) {
            setStatus(`Couldn't prepare Gemini Nano: ${e instanceof Error ? e.message : String(e)}`);
          }
        }}
      >
        Prepare the on-device model
      </button>
      {result && (
        <section className="mt-4 rounded-[14px] border border-hairline bg-sheet p-4" data-testid="result">
          <p className="text-body">
            <strong data-testid="source">{result.inferenceSource === 'on_device' ? 'Ran on this device' : result.inferenceSource === 'in_cloud' ? 'Ran in the cloud' : result.inferenceSource}</strong>
            {' '}({result.model}, {Math.round(result.latencyMs)} ms). Router: {result.decision.explain}.
          </p>
          {result.error && <p className="mt-2 text-safety" data-testid="error">{result.error}</p>}
          <pre className="mt-3 whitespace-pre-wrap text-secondary" data-testid="json">{JSON.stringify(result.data, null, 2)}</pre>
        </section>
      )}
    </main>
  );
}
