// Speech to text on Chrome: the Web Speech API with on-device recognition (`processLocally`) when Chrome
// has the language pack, so the walk's words never leave the laptop. Falls back to Chrome's regular
// recognizer (which needs a connection), and the page always offers typing instead.

type Rec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
type RecCtor = (new () => Rec) & {
  available?: (o: { langs: string[]; processLocally: boolean }) => Promise<string>;
  install?: (o: { langs: string[]; processLocally: boolean }) => Promise<boolean>;
};

function ctor(): RecCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export type SpeechMode = 'on_device' | 'cloud' | 'none';

/** 'available' | 'downloadable' | 'downloading' | 'unavailable' for on-device English recognition. */
export async function onDeviceSpeechStatus(): Promise<string> {
  const C = ctor();
  if (!C?.available) return 'unavailable';
  try {
    return await C.available({ langs: ['en-US'], processLocally: true });
  } catch {
    return 'unavailable';
  }
}

export async function installOnDeviceSpeech(): Promise<boolean> {
  const C = ctor();
  if (!C?.install) return false;
  try {
    return await C.install({ langs: ['en-US'], processLocally: true });
  } catch {
    return false;
  }
}

export interface SpeechHandlers {
  onPartial(text: string): void;
  onFinal(text: string, startMs: number, endMs: number): void;
  onError(message: string): void;
}

/** Continuous listening that restarts itself after each pause. Times are ms since `t0`. */
export class Listener {
  private rec: Rec | null = null;
  private running = false;
  private utteranceStart: number | null = null;
  mode: SpeechMode = 'none';

  constructor(private handlers: SpeechHandlers, private t0: () => number) {}

  async start(): Promise<SpeechMode> {
    const C = ctor();
    if (!C) {
      this.mode = 'none';
      return this.mode;
    }
    const local = (await onDeviceSpeechStatus()) === 'available';
    this.mode = local ? 'on_device' : navigator.onLine ? 'cloud' : 'none';
    if (this.mode === 'none') return this.mode;
    this.running = true;
    this.spawn(C, local);
    return this.mode;
  }

  private spawn(C: RecCtor, local: boolean) {
    const rec = new C();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    if (local) rec.processLocally = true;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const text = r[0]?.transcript?.trim() ?? '';
        if (!text) continue;
        if (this.utteranceStart == null) this.utteranceStart = this.t0();
        if (r.isFinal) {
          const start = this.utteranceStart;
          this.utteranceStart = null;
          this.handlers.onPartial('');
          this.handlers.onFinal(text, start, this.t0());
        } else {
          this.handlers.onPartial(text);
        }
      }
    };
    rec.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') this.handlers.onError(e.error);
    };
    rec.onend = () => {
      if (this.running) setTimeout(() => this.running && this.spawn(C, local), 150);
    };
    this.rec = rec;
    try {
      rec.start();
    } catch (err) {
      this.handlers.onError(err instanceof Error ? err.message : String(err));
    }
  }

  stop() {
    this.running = false;
    this.rec?.stop();
    this.rec = null;
  }
}
