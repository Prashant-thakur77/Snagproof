// Pointing on the web: MediaPipe Hand Landmarker runs in the browser (WebAssembly + GPU delegate) on the
// camera stream. The index fingertip (landmark 8) is tracked; a "hold" is the fingertip staying still for
// at least 0.4 s and 4 frames (each step <= 2% of the frame diagonal, drift <= 5%) while the index finger is
// extended. When a defect is described, the hold closest to the sentence marks the spot on the evidence photo.
import type { HandLandmarker as HandLandmarkerT } from '@mediapipe/tasks-vision';

export interface TipSample {
  t: number; // ms since the walk started
  x: number; // 0..1
  y: number; // 0..1
  pointing: boolean;
}

export interface Hold {
  start: number;
  end: number;
  x: number;
  y: number;
}

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task';

const HOLD_MIN_MS = 400;
const HOLD_MIN_FRAMES = 4;
const STEP_MAX = 0.02; // of the diagonal (normalised coordinates, diagonal = sqrt(2))
const DRIFT_MAX = 0.05;

let loading: Promise<HandLandmarkerT | null> | null = null;

export function loadHandLandmarker(): Promise<HandLandmarkerT | null> {
  if (!loading) {
    loading = (async () => {
      try {
        const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
        const files = await FilesetResolver.forVisionTasks(WASM);
        return await HandLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.5,
        });
      } catch {
        return null; // pointing is optional: voice-only items still work
      }
    })();
  }
  return loading;
}

const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

/** Index finger straight (tip far from the wrist relative to its knuckle) and the middle finger curled. */
function isPointing(lm: { x: number; y: number }[]): boolean {
  const wrist = lm[0];
  const indexExtended = dist(lm[8].x, lm[8].y, wrist.x, wrist.y) > 1.3 * dist(lm[5].x, lm[5].y, wrist.x, wrist.y);
  const middleCurled = dist(lm[12].x, lm[12].y, wrist.x, wrist.y) < 1.15 * dist(lm[9].x, lm[9].y, wrist.x, wrist.y);
  return indexExtended && middleCurled;
}

export class FingertipTracker {
  samples: TipSample[] = [];
  last: TipSample | null = null;

  constructor(private landmarker: HandLandmarkerT) {}

  detect(video: HTMLVideoElement, t: number): TipSample | null {
    if (!video.videoWidth) return null;
    const res = this.landmarker.detectForVideo(video, performance.now());
    const lm = res.landmarks?.[0];
    if (!lm) {
      this.last = null;
      return null;
    }
    const s: TipSample = { t, x: lm[8].x, y: lm[8].y, pointing: isPointing(lm) };
    this.samples.push(s);
    this.samples = this.samples.filter((x) => t - x.t < 15_000);
    this.last = s;
    return s;
  }

  /** Holds found between `from` and `to` (ms). */
  holds(from: number, to: number): Hold[] {
    const pts = this.samples.filter((s) => s.t >= from && s.t <= to && s.pointing);
    const out: Hold[] = [];
    let run: TipSample[] = [];
    const flush = () => {
      if (run.length >= HOLD_MIN_FRAMES && run[run.length - 1].t - run[0].t >= HOLD_MIN_MS) {
        const xs = run.map((r) => r.x).sort((a, b) => a - b);
        const ys = run.map((r) => r.y).sort((a, b) => a - b);
        out.push({ start: run[0].t, end: run[run.length - 1].t, x: xs[xs.length >> 1], y: ys[ys.length >> 1] });
      }
      run = [];
    };
    for (const p of pts) {
      if (!run.length) {
        run.push(p);
        continue;
      }
      const prev = run[run.length - 1];
      const mx = run.reduce((a, r) => a + r.x, 0) / run.length;
      const my = run.reduce((a, r) => a + r.y, 0) / run.length;
      const still = dist(p.x, p.y, prev.x, prev.y) <= STEP_MAX * Math.SQRT2 && dist(p.x, p.y, mx, my) <= DRIFT_MAX * Math.SQRT2;
      const contiguous = p.t - prev.t <= 400;
      if (still && contiguous) run.push(p);
      else {
        flush();
        run.push(p);
      }
    }
    flush();
    return out;
  }

  /** The longest hold within -2 s / +1 s of a sentence that starts at `startMs` and ends at `endMs`. */
  holdFor(startMs: number, endMs: number): Hold | null {
    const hs = this.holds(startMs - 2000, endMs + 1000);
    if (!hs.length) return null;
    return hs.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a));
  }
}

/** Draws a hollow blue ring with a white halo at the pointed spot; returns a new JPEG data URL. */
export async function markPointer(dataUrl: string, x: number, y: number): Promise<string> {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0);
  const r = Math.max(8, Math.min(c.width, c.height) / 40);
  ctx.lineWidth = r / 2.2;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x * c.width, y * c.height, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = r / 3.5;
  ctx.strokeStyle = '#1A57AD';
  ctx.stroke();
  return c.toDataURL('image/jpeg', 0.88);
}
