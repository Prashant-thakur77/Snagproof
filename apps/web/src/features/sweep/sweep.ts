// The walk-video sweep: a recording from smart glasses, a helmet cam or a phone goes in, the cloud
// vision model (Gemini, T12) finds the defects the inspector missed, and each one can become a punch
// item. On-device drafting handles the live walk; this heavy video pass is cloud-only by design.
import { addDoc, collection, doc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { ensureSignedIn, firestore } from '../../firebase/app';
import { localFrames } from '../../api/firebase';
import { runTask } from '../../ai/hybrid';
import { SweepSchema, t12SweepPrompt, type SweepFinding, type SweepResult } from '../../ai/prompts';
import type { InferenceKind } from '../../components/InferencePill';

export interface Frame {
  t: number; // seconds into the video
  dataUrl: string; // full-res-enough JPEG for the thumbnail
  base64: string; // the bytes sent to the model
}

export interface SweepItem extends SweepFinding {
  id: string;
  t: number;
  thumb: string;
  duplicate: boolean;
}

/** Sample frames from a video file, in order, downscaled. Pure DOM; needs a browser. */
export async function extractFrames(file: File, opts: { maxFrames?: number; everyS?: number; maxWidth?: number } = {}): Promise<Frame[]> {
  const { maxFrames = 16, everyS = 1.5, maxWidth = 512 } = opts;
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  try {
    await new Promise<void>((res, rej) => {
      video.onloadedmetadata = () => res();
      video.onerror = () => rej(new Error('That file could not be read as a video.'));
    });
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    if (!duration) throw new Error('That video has no readable length.');
    const n = Math.min(maxFrames, Math.max(3, Math.round(duration / everyS)));
    const scale = Math.min(1, maxWidth / (video.videoWidth || maxWidth));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((video.videoWidth || maxWidth) * scale));
    canvas.height = Math.max(1, Math.round((video.videoHeight || Math.round(maxWidth * 0.56)) * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser can’t process the video frames.');
    const frames: Frame[] = [];
    for (let i = 0; i < n; i++) {
      const t = (duration * (i + 0.5)) / n;
      await seek(video, t);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
      frames.push({ t, dataUrl, base64: dataUrl.split(',')[1] ?? '' });
    }
    return frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function seek(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((res) => {
    const on = () => {
      video.removeEventListener('seeked', on);
      res();
    };
    video.addEventListener('seeked', on);
    video.currentTime = Math.min(t, Math.max(0, (video.duration || t) - 0.05));
  });
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !['the', 'and', 'with', 'near', 'above', 'below', 'this'].includes(w));

/** Is this finding already on the punch list? Token overlap against existing titles. */
export function isDuplicate(title: string, existingTitles: string[]): boolean {
  const a = new Set(norm(title));
  if (a.size === 0) return false;
  return existingTitles.some((e) => {
    const b = new Set(norm(e));
    if (b.size === 0) return false;
    let shared = 0;
    for (const w of a) if (b.has(w)) shared++;
    return shared / Math.min(a.size, b.size) >= 0.6;
  });
}

/** Attach each finding to the frame it names, with a timestamp and a duplicate flag. Pure. */
export function mapFindings(findings: SweepFinding[], frames: Pick<Frame, 't' | 'dataUrl'>[], existingTitles: string[]): SweepItem[] {
  return findings.map((f, i) => {
    const idx = Math.max(0, Math.min(frames.length - 1, (f.frame ?? 1) - 1));
    const frame = frames[idx];
    return { ...f, id: `sweep-${i}`, t: frame?.t ?? 0, thumb: frame?.dataUrl ?? '', duplicate: isDuplicate(f.title, existingTitles) };
  });
}

export interface SweepRun {
  kind: InferenceKind;
  model: string;
  latencyMs: number;
  explain: string;
  error?: string;
  items: SweepItem[];
}

/** Run the cloud sweep over the sampled frames and map the findings. */
export async function runSweep(projectId: string, frames: Frame[], existingTitles: string[]): Promise<SweepRun> {
  const r = await runTask<SweepResult>({
    task: 'T12',
    prompt: t12SweepPrompt({ count: frames.length }),
    schema: SweepSchema,
    images: frames.map((f) => ({ base64: f.base64, mimeType: 'image/jpeg' as const })),
    cloudModelKey: 'model_cloud_vision',
    context: { projectId },
  });
  const kind: InferenceKind = r.inferenceSource === 'queued' ? 'queued' : r.inferenceSource === 'skipped' ? 'skipped' : 'in_cloud';
  return {
    kind,
    model: r.model,
    latencyMs: r.latencyMs,
    explain: r.decision.explain,
    error: r.error,
    items: r.data ? mapFindings(r.data.findings, frames, existingTitles) : [],
  };
}

/** Add one swept finding to the project as a punch item that still needs a look. Live projects only. */
export async function addSweepItem(projectId: string, item: SweepItem): Promise<number> {
  await ensureSignedIn();
  const itemsCol = collection(firestore(), 'projects', projectId, 'items');
  const snap = await getDocs(itemsCol);
  const number = snap.docs.reduce((m, d) => Math.max(m, Number(d.data().number ?? 0)), 0) + 1;
  const ref = await addDoc(itemsCol, {
    number,
    origin_walk_id: 'video-sweep',
    title: item.title,
    description: item.title,
    action: '',
    trade: item.trade,
    room: item.room,
    location_detail: null,
    severity: item.severity,
    status: 'needs_review',
    review_reason: 'Found by the cloud sweep; check it against the footage.',
    quote: null,
    quote_start_s: null,
    quote_end_s: null,
    confidence: null,
    evidence: null,
    precheck: null,
    verification: null,
    provenance: {
      drafted_by: { inference_source: 'in_cloud', model: 'gemini-3.8-flash', router_explain: 'Whole-walk video sweep (T12)', latency_ms: 0 },
      offline: false,
      capture_source_kind: 'imported_video',
      platform: 'web',
    },
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  });
  if (item.thumb) localFrames.set(`${projectId}~${ref.id}`, item.thumb);
  // Touch the project doc timestamp so the dashboard's listener refreshes counts.
  await setDoc(doc(firestore(), 'projects', projectId), { updated_at: serverTimestamp() }, { merge: true }).catch(() => {});
  return number;
}
