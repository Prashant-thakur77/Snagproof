// Firebase AI Logic hybrid inference for the web: one place that builds models, routes each task,
// runs it, parses the JSON and records where it ran (`response.inferenceSource`).
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  AgentPlatformBackend,
  InferenceMode,
  InferenceSource,
  type GenerativeModel,
  type ObjectSchema,
  type Part,
} from 'firebase/ai';
import { firebaseApp } from '../firebase/app';
import { estimateTokens, route, type ModelStatus, type RouteDecision, type TaskId, type Mode } from './router';
import { deviceState } from './device';
import { logModelCall, type ModelCallRecord } from './log';

let ai: ReturnType<typeof getAI> | undefined;
function aiInstance() {
  if (!ai) {
    // Agent Platform (Vertex AI) Gemini API bills through the project's Blaze account; the Gemini Developer API is the
    // alternative (`VITE_AI_BACKEND=googleai`). Both run through Firebase AI Logic with App Check.
    const backend = import.meta.env.VITE_AI_BACKEND === 'googleai' ? new GoogleAIBackend() : new AgentPlatformBackend('global');
    ai = getAI(firebaseApp(), { backend, useLimitedUseAppCheckTokens: true });
  }
  return ai;
}

/** Name of the on-device model as shown to people. */
export const ON_DEVICE_MODEL_LABEL = 'Gemini Nano';

type ChromeLanguageModel = {
  availability(opts?: unknown): Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
};

/** Chrome's own check of whether Gemini Nano can run here (`LanguageModel.availability()`). */
export async function onDeviceStatus(withImage = false): Promise<ModelStatus> {
  const lm = (globalThis as unknown as { LanguageModel?: ChromeLanguageModel }).LanguageModel;
  if (!lm) return 'unavailable';
  try {
    const opts = withImage
      ? { expectedInputs: [{ type: 'text', languages: ['en'] }, { type: 'image' }], expectedOutputs: [{ type: 'text', languages: ['en'] }] }
      : { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] };
    return await lm.availability(opts);
  } catch {
    return 'unavailable';
  }
}

const modelCache = new Map<string, GenerativeModel>();

/** Plain JSON Schema for Chrome's `responseConstraint` (Schema.toJSON exists at runtime but isn't typed). */
function schemaJson(schema: ObjectSchema): object {
  return (schema as unknown as { toJSON(): object }).toJSON();
}

export function hybridModel(opts: { mode: Mode; cloudModel: string; schema?: ObjectSchema; withImage?: boolean }): GenerativeModel {
  const key = `${opts.mode}|${opts.cloudModel}|${opts.withImage ? 'img' : 'txt'}|${opts.schema ? JSON.stringify(schemaJson(opts.schema)) : '-'}`;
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
      createOptions: {
        expectedInputs: opts.withImage
          ? [{ type: 'text', languages: ['en'] }, { type: 'image' }]
          : [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      },
      promptOptions: opts.schema ? { responseConstraint: schemaJson(opts.schema) } : undefined,
    },
  });
  modelCache.set(key, model);
  return model;
}

/**
 * Downloads and prepares Gemini Nano. Chrome requires a user gesture, so call this from a click.
 * `onProgress` receives 0..1.
 */
export async function prepareOnDeviceModel(onProgress?: (p: number) => void): Promise<ModelStatus> {
  const rc = deviceState().rc;
  const model = hybridModel({ mode: InferenceMode.PREFER_ON_DEVICE, cloudModel: rc.model_cloud_text, withImage: true });
  await model.initializeDeviceModel((p) => onProgress?.(p));
  return onDeviceStatus(true);
}

/** USD per 1M tokens (input, output), Gemini Developer API paid tier, 2026-11-30. On-device is free. */
const PRICES: Record<string, [number, number]> = {
  'gemini-3.5-flash-lite': [0.3, 2.5],
  'gemini-3.8-flash': [0.75, 3.75],
  'gemini-4-hydrogen': [1.5, 7.5],
};

const isRateLimited = (e: unknown) => /\b429\b|resource exhausted|quota/i.test(e instanceof Error ? e.message : String(e));
const sleepMs = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * A new project's cloud quota is small, so a 429 is retried with backoff (1.5 s, then 4 s), and the last try
 * uses the other cloud model. On-device calls never hit this path.
 */
async function generateWithRetry(
  model: GenerativeModel,
  parts: Part[],
  mode: Mode,
  opts: { schema?: ObjectSchema },
  cloudModel: string,
  withImage: boolean,
) {
  const alternate = cloudModel === 'gemini-3.5-flash-lite' ? 'gemini-3.8-flash' : 'gemini-3.5-flash-lite';
  const attempts: [GenerativeModel, number][] = [
    [model, 0],
    [model, 1500],
    [hybridModel({ mode, cloudModel: alternate, schema: opts.schema, withImage }), 4000],
  ];
  let last: unknown;
  for (const [m, wait] of attempts) {
    if (wait) await sleepMs(wait);
    try {
      return await m.generateContent(parts);
    } catch (e) {
      last = e;
      if (!isRateLimited(e)) throw e;
    }
  }
  throw last;
}

export interface TaskResult<T> {
  data: T | null;
  text: string;
  decision: RouteDecision;
  inferenceSource: 'on_device' | 'in_cloud' | 'rules' | 'queued' | 'skipped';
  model: string;
  latencyMs: number;
  error?: string;
}

export interface RunTaskOptions<T> {
  task: TaskId;
  prompt: string;
  images?: { base64: string; mimeType: 'image/jpeg' | 'image/png' }[];
  schema?: ObjectSchema;
  cloudModelKey?: 'model_cloud_text' | 'model_cloud_vision' | 'model_cloud_compare' | 'model_cloud_av';
  privacyStrict?: boolean;
  /** Deterministic answer when the router says rules (no model). */
  rules?: () => T;
  context?: Pick<ModelCallRecord, 'projectId' | 'walkId' | 'itemId'>;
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

export async function runTask<T>(opts: RunTaskOptions<T>): Promise<TaskResult<T>> {
  const state = deviceState();
  const images = opts.images ?? [];
  const status = await onDeviceStatus(images.length > 0);
  const decision = route({
    task: opts.task,
    platform: 'web',
    connectivity: state.connectivity,
    batteryPct: state.batteryPct,
    lowPower: false,
    model: status,
    needs: { images: images.length, audio: false, video: false, tools: false },
    estTokens: estimateTokens(opts.prompt, images.length),
    privacyStrict: Boolean(opts.privacyStrict) || state.privateSite,
    rc: state.rc,
  });
  const cloudModel = state.rc[opts.cloudModelKey ?? 'model_cloud_text'] || 'gemini-3.5-flash-lite';
  const started = performance.now();
  const base = { task: opts.task, routerReason: decision.reason, routerExplain: decision.explain, requestedMode: decision.mode ?? null, ...opts.context };

  if (decision.action === 'fallback_rules' && opts.rules) {
    const data = opts.rules();
    const r: TaskResult<T> = { data, text: '', decision, inferenceSource: 'rules', model: 'rules', latencyMs: performance.now() - started };
    void logModelCall({ ...base, inferenceSource: 'rules', model: 'rules', latencyMs: r.latencyMs, ok: true, tokensIn: 0, tokensOut: 0, costUsd: 0 });
    return r;
  }
  if (decision.action === 'queue' || decision.action === 'skip' || decision.action === 'fallback_rules') {
    const kind = decision.action === 'skip' ? 'skipped' : 'queued';
    return { data: null, text: '', decision, inferenceSource: kind, model: cloudModel, latencyMs: 0 };
  }

  const mode = decision.mode ?? InferenceMode.PREFER_ON_DEVICE;
  const model = hybridModel({ mode, cloudModel, schema: opts.schema, withImage: images.length > 0 });
  const parts: Part[] = [
    { type: 'text', text: opts.prompt },
    ...images.map((im): Part => ({ type: 'inlineData', inlineData: { data: im.base64, mimeType: im.mimeType } })),
  ];
  try {
    const result = await generateWithRetry(model, parts, mode, opts, cloudModel, images.length > 0);
    const text = result.response.text();
    const source = result.response.inferenceSource === InferenceSource.ON_DEVICE ? 'on_device' : 'in_cloud';
    const latencyMs = performance.now() - started;
    const usage = result.response.usageMetadata;
    const tokensIn = usage?.promptTokenCount ?? estimateTokens(opts.prompt, images.length);
    const tokensOut = usage?.candidatesTokenCount ?? Math.ceil(text.length / 4);
    const price = PRICES[cloudModel] ?? PRICES['gemini-3.8-flash'];
    const costUsd = source === 'in_cloud' ? (tokensIn * price[0] + tokensOut * price[1]) / 1e6 : 0;
    const modelName = source === 'on_device' ? ON_DEVICE_MODEL_LABEL : cloudModel;
    void logModelCall({ ...base, inferenceSource: source, model: modelName, latencyMs, ok: true, tokensIn, tokensOut, costUsd });
    return { data: parseJson<T>(text), text, decision, inferenceSource: source, model: modelName, latencyMs };
  } catch (err) {
    const latencyMs = performance.now() - started;
    const message = err instanceof Error ? err.message : String(err);
    // Attribute the failure to where it was meant to run, not always the cloud.
    const failSource = mode === InferenceMode.ONLY_ON_DEVICE ? 'on_device' : 'in_cloud';
    const failModel = failSource === 'on_device' ? ON_DEVICE_MODEL_LABEL : cloudModel;
    void logModelCall({ ...base, inferenceSource: failSource, model: failModel, latencyMs, ok: false, error: message.slice(0, 300), tokensIn: 0, tokensOut: 0, costUsd: 0 });
    if (opts.rules) {
      return { data: opts.rules(), text: '', decision, inferenceSource: 'rules', model: 'rules', latencyMs, error: message };
    }
    return { data: null, text: '', decision, inferenceSource: failSource, model: failModel, latencyMs, error: message };
  }
}

/**
 * Streaming variant for free text (the owner update): same routing and logging as runTask, but the text
 * arrives as Gemini writes it (`generateContentStream`), on the device or in the cloud.
 */
export async function streamTask(opts: {
  task: TaskId;
  prompt: string;
  privacyStrict?: boolean;
  onText: (text: string) => void;
  context?: Pick<ModelCallRecord, 'projectId' | 'walkId' | 'itemId'>;
}): Promise<TaskResult<string>> {
  const state = deviceState();
  const status = await onDeviceStatus(false);
  const decision = route({
    task: opts.task,
    platform: 'web',
    connectivity: state.connectivity,
    batteryPct: state.batteryPct,
    lowPower: false,
    model: status,
    needs: { images: 0, audio: false, video: false, tools: false },
    estTokens: estimateTokens(opts.prompt),
    privacyStrict: Boolean(opts.privacyStrict) || state.privateSite,
    rc: state.rc,
  });
  const cloudModel = state.rc.model_cloud_text || 'gemini-3.5-flash-lite';
  if (decision.action !== 'call' && decision.action !== 'chunk') {
    return { data: null, text: '', decision, inferenceSource: decision.action === 'skip' ? 'skipped' : 'queued', model: cloudModel, latencyMs: 0 };
  }
  const mode = decision.mode ?? InferenceMode.PREFER_ON_DEVICE;
  const model = hybridModel({ mode, cloudModel });
  const started = performance.now();
  const base = { task: opts.task, routerReason: decision.reason, routerExplain: decision.explain, requestedMode: mode, ...opts.context };
  try {
    const result = await model.generateContentStream([{ type: 'text', text: opts.prompt }]);
    let text = '';
    let firstTokenMs: number | null = null;
    for await (const chunk of result.stream) {
      const piece = chunk.text();
      if (piece && firstTokenMs == null) firstTokenMs = performance.now() - started;
      text += piece;
      opts.onText(text);
    }
    const final = await result.response;
    const source = final.inferenceSource === InferenceSource.ON_DEVICE ? 'on_device' : 'in_cloud';
    const latencyMs = performance.now() - started;
    const tokensIn = final.usageMetadata?.promptTokenCount ?? estimateTokens(opts.prompt);
    const tokensOut = final.usageMetadata?.candidatesTokenCount ?? Math.ceil(text.length / 4);
    const price = PRICES[cloudModel] ?? PRICES['gemini-3.8-flash'];
    const costUsd = source === 'in_cloud' ? (tokensIn * price[0] + tokensOut * price[1]) / 1e6 : 0;
    const modelName = source === 'on_device' ? ON_DEVICE_MODEL_LABEL : cloudModel;
    void logModelCall({ ...base, inferenceSource: source, model: modelName, latencyMs, ok: true, tokensIn, tokensOut, costUsd });
    if (firstTokenMs != null) console.info(`[snagproof] ${opts.task} first words after ${Math.round(firstTokenMs)} ms`);
    return { data: text, text, decision, inferenceSource: source, model: modelName, latencyMs };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    void logModelCall({ ...base, inferenceSource: 'in_cloud', model: cloudModel, latencyMs: performance.now() - started, ok: false, error: message.slice(0, 300), tokensIn: 0, tokensOut: 0, costUsd: 0 });
    return { data: null, text: '', decision, inferenceSource: 'in_cloud', model: cloudModel, latencyMs: performance.now() - started, error: message };
  }
}
