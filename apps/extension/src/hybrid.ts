// Firebase AI Logic hybrid inference for the extension side panel: the Smart Router picks the mode,
// the hybrid model runs on Gemini Nano in Chrome or in the cloud, and `response.inferenceSource`
// says where it actually ran. Every call is kept in a session list for the "Calls this session" panel.
import {
  getAI,
  getGenerativeModel,
  AgentPlatformBackend,
  InferenceMode,
  InferenceSource,
  type GenerativeModel,
  type ObjectSchema,
} from 'firebase/ai';
import { firebaseApp } from './firebase';
import { RC_DEFAULTS } from './shared/rcDefaults';
import { estimateTokens, route, type Connectivity, type ModelStatus, type Mode, type RouteDecision, type TaskId } from './shared/router';

export const ON_DEVICE_MODEL_LABEL = 'Gemini Nano';
const RC: Record<string, string> = Object.fromEntries(Object.entries(RC_DEFAULTS).map(([k, v]) => [k, String(v)]));

let ai: ReturnType<typeof getAI> | undefined;
function aiInstance() {
  const app = firebaseApp();
  if (!app) throw new Error('Firebase is not started: enter the App Check debug token first');
  if (!ai) ai = getAI(app, { backend: new AgentPlatformBackend('global'), useLimitedUseAppCheckTokens: true });
  return ai;
}

// ---------- connectivity ----------
export function connectivity(): Connectivity {
  return navigator.onLine === false ? 'offline' : 'online';
}

// ---------- on-device model ----------
type ChromeLanguageModel = {
  availability(opts?: unknown): Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
};
const TEXT_IO = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

export function hasPromptApi(): boolean {
  return Boolean((globalThis as unknown as { LanguageModel?: unknown }).LanguageModel);
}

/** Chrome's own check of whether Gemini Nano can run here (`LanguageModel.availability()`). */
export async function onDeviceStatus(): Promise<ModelStatus> {
  const lm = (globalThis as unknown as { LanguageModel?: ChromeLanguageModel }).LanguageModel;
  if (!lm) return 'unavailable';
  try {
    return await lm.availability(TEXT_IO);
  } catch {
    return 'unavailable';
  }
}

const modelCache = new Map<string, GenerativeModel>();
function schemaJson(schema: ObjectSchema): object {
  return (schema as unknown as { toJSON(): object }).toJSON();
}

export function hybridModel(opts: { mode: Mode; cloudModel: string; schema?: ObjectSchema }): GenerativeModel {
  const key = `${opts.mode}|${opts.cloudModel}|${opts.schema ? JSON.stringify(schemaJson(opts.schema)) : '-'}`;
  const hit = modelCache.get(key);
  if (hit) return hit;
  const model = getGenerativeModel(aiInstance(), {
    mode: opts.mode,
    inCloudParams: {
      model: opts.cloudModel,
      generationConfig: opts.schema
        ? { responseMimeType: 'application/json', responseSchema: opts.schema, temperature: 0.2 }
        : { temperature: 0.4 },
    },
    onDeviceParams: {
      createOptions: TEXT_IO as never,
      promptOptions: opts.schema ? { responseConstraint: schemaJson(opts.schema) } : undefined,
    },
  });
  modelCache.set(key, model);
  return model;
}

/** Downloads Gemini Nano through Firebase AI Logic. Chrome needs a user gesture: call from a click. */
export async function downloadOnDeviceModel(onProgress?: (p: number) => void): Promise<ModelStatus> {
  const model = hybridModel({ mode: InferenceMode.PREFER_ON_DEVICE, cloudModel: RC.model_cloud_text });
  await model.initializeDeviceModel((p) => onProgress?.(p));
  return onDeviceStatus();
}

// ---------- session log ----------
export type Source = 'on_device' | 'in_cloud' | 'rules' | 'queued' | 'skipped';
export interface CallRecord {
  id: number;
  task: TaskId;
  source: Source;
  model: string;
  latencyMs: number;
  explain: string;
  ok: boolean;
  error?: string;
  at: number;
}
const calls: CallRecord[] = [];
const listeners = new Set<() => void>();
let nextId = 1;
export const sessionCalls = () => calls;
export function subscribeCalls(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function record(rec: Omit<CallRecord, 'id' | 'at'>) {
  calls.unshift({ ...rec, id: nextId++, at: Date.now() });
  listeners.forEach((l) => l());
  console.info(`[snagproof] ${rec.task} ran ${rec.source} (${rec.model}, ${Math.round(rec.latencyMs)} ms, router: ${rec.explain})${rec.ok ? '' : ` failed: ${rec.error}`}`);
}

// ---------- run one task ----------
export interface TaskResult<T> {
  data: T | null;
  text: string;
  decision: RouteDecision;
  source: Source;
  model: string;
  latencyMs: number;
  error?: string;
}

function parseJson<T>(text: string): T | null {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end < start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

export async function runTask<T>(opts: { task: TaskId; prompt: string; schema?: ObjectSchema; rules?: () => T }): Promise<TaskResult<T>> {
  const status = await onDeviceStatus();
  const decision = route({
    task: opts.task,
    platform: 'extension',
    connectivity: connectivity(),
    batteryPct: 100,
    lowPower: false,
    model: status,
    needs: { images: 0, audio: false, video: false, tools: false },
    estTokens: estimateTokens(opts.prompt),
    privacyStrict: false,
    rc: RC,
  });
  const cloudModel = RC.model_cloud_text || 'gemini-3.5-flash-lite';
  const started = performance.now();

  if (decision.action === 'fallback_rules' && opts.rules) {
    const data = opts.rules();
    const latencyMs = performance.now() - started;
    record({ task: opts.task, source: 'rules', model: 'Rules', latencyMs, explain: decision.explain, ok: true });
    return { data, text: '', decision, source: 'rules', model: 'Rules', latencyMs };
  }
  if (decision.action === 'queue' || decision.action === 'skip' || decision.action === 'fallback_rules') {
    const source: Source = decision.action === 'skip' ? 'skipped' : 'queued';
    record({ task: opts.task, source, model: '-', latencyMs: 0, explain: decision.explain, ok: false, error: decision.explain });
    return { data: null, text: '', decision, source, model: '-', latencyMs: 0 };
  }

  const mode = decision.mode ?? InferenceMode.PREFER_ON_DEVICE;
  try {
    const model = hybridModel({ mode, cloudModel, schema: opts.schema });
    const result = await model.generateContent(opts.prompt);
    const text = result.response.text();
    const source: Source = result.response.inferenceSource === InferenceSource.ON_DEVICE ? 'on_device' : 'in_cloud';
    const latencyMs = performance.now() - started;
    const modelName = source === 'on_device' ? ON_DEVICE_MODEL_LABEL : cloudModel;
    const data = parseJson<T>(text);
    record({ task: opts.task, source, model: modelName, latencyMs, explain: decision.explain, ok: data != null, error: data ? undefined : 'Answer was not valid JSON' });
    return { data, text, decision, source, model: modelName, latencyMs, error: data ? undefined : 'The answer came back in a shape Snagproof could not read. Try again.' };
  } catch (err) {
    const latencyMs = performance.now() - started;
    const message = err instanceof Error ? err.message : String(err);
    record({ task: opts.task, source: 'in_cloud', model: cloudModel, latencyMs, explain: decision.explain, ok: false, error: message.slice(0, 300) });
    if (opts.rules) {
      return { data: opts.rules(), text: '', decision, source: 'rules', model: 'Rules', latencyMs, error: message };
    }
    return { data: null, text: '', decision, source: 'in_cloud', model: cloudModel, latencyMs, error: message };
  }
}
