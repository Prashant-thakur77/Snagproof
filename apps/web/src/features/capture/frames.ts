// Camera frames for evidence: a ring buffer of recent JPEG snapshots with a sharpness score
// (variance of the Laplacian on a small grey copy), so the clearest frame near each defect wins.

export interface Frame {
  t: number; // ms since the walk started
  dataUrl: string;
  w: number;
  h: number;
  sharpness: number;
}

const KEEP_MS = 6000;
const LONG_SIDE = 1024;

export class FrameBuffer {
  private frames: Frame[] = [];
  private canvas = document.createElement('canvas');
  private small = document.createElement('canvas');

  grab(video: HTMLVideoElement, t: number): Frame | null {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return null;
    const scale = Math.min(1, LONG_SIDE / Math.max(vw, vh));
    const w = Math.round(vw * scale);
    const h = Math.round(vh * scale);
    this.canvas.width = w;
    this.canvas.height = h;
    const ctx = this.canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, w, h);
    const frame: Frame = { t, dataUrl: this.canvas.toDataURL('image/jpeg', 0.85), w, h, sharpness: this.sharpness(video) };
    this.frames.push(frame);
    this.frames = this.frames.filter((f) => t - f.t <= KEEP_MS);
    return frame;
  }

  /** The sharpest frame between `from` and `to` (ms), else the latest. */
  best(from: number, to: number): Frame | null {
    const window = this.frames.filter((f) => f.t >= from && f.t <= to);
    const pool = window.length ? window : this.frames;
    if (!pool.length) return null;
    return pool.reduce((a, b) => (b.sharpness > a.sharpness ? b : a));
  }

  private sharpness(video: HTMLVideoElement): number {
    const W = 160;
    const H = Math.max(1, Math.round((video.videoHeight / video.videoWidth) * W));
    this.small.width = W;
    this.small.height = H;
    const ctx = this.small.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 0;
    ctx.drawImage(video, 0, 0, W, H);
    const { data } = ctx.getImageData(0, 0, W, H);
    const g = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) g[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    let sum = 0;
    let sumSq = 0;
    let n = 0;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        const lap = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - W] - g[i + W];
        sum += lap;
        sumSq += lap * lap;
        n++;
      }
    }
    const mean = sum / Math.max(1, n);
    return sumSq / Math.max(1, n) - mean * mean;
  }
}

export const dataUrlBase64 = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);
