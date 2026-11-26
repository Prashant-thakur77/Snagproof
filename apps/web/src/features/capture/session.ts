// One walk on this device: each spoken sentence -> T1 (sort it) -> T2 (draft the item with the clearest
// frame) -> T3 (on-device photo pre-check) -> Firestore. Cloud steps (upload + T4 verify) wait in a queue
// until there's signal, and run exactly once per item.
import { addDoc, collection, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { ref, uploadString, getDownloadURL } from 'firebase/storage';
import { firebaseAuth, firebaseStorage, firestore } from '../../firebase/app';
import { runTask, type TaskResult } from '../../ai/hybrid';
import { deviceState } from '../../ai/device';
import {
  classifyByRules,
  draftByRules,
  ItemCheckSchema,
  ItemDraftSchema,
  PrecheckSchema,
  t1Prompt,
  t2Prompt,
  t3Prompt,
  t4Prompt,
  TurnLabelSchema,
  type ItemCheck,
  type ItemDraft,
  type Precheck,
  type TurnLabel,
} from '../../ai/prompts';
import { dataUrlBase64, type Frame } from './frames';
import { markPointer, type Hold } from './pointing';
import { localFrames } from '../../api/firebase';
import type { InferenceKind } from '../../components/InferencePill';

export interface Step {
  kind: InferenceKind;
  model?: string;
  latencyMs?: number;
  why?: string;
}

export interface CapturedItem {
  id: string; // Firestore doc id
  number: number;
  quote: string;
  frame: Frame | null;
  draft: ItemDraft | null;
  status: 'open' | 'needs_review';
  reviewReason: string | null;
  drafted: Step;
  precheck: Step & { ok?: boolean; issue?: string | null };
  verify: Step & { ok?: boolean; note?: string | null };
  offline: boolean;
  pointer?: { x: number; y: number };
  needsRedraft?: boolean;
  defect?: string;
  room?: string | null;
}

export interface TurnLine {
  idx: number;
  text: string;
  startMs: number;
  label: TurnLabel | null;
  step: Step;
}

const stepOf = (r: TaskResult<unknown>): Step => ({
  kind: r.inferenceSource === 'on_device' ? 'on_device' : r.inferenceSource === 'in_cloud' ? 'in_cloud' : r.inferenceSource === 'rules' ? 'rules' : r.inferenceSource === 'queued' ? 'queued' : 'skipped',
  model: r.model,
  latencyMs: r.latencyMs,
  why: r.decision.explain,
});

export class WalkSession {
  readonly walkId: string;
  readonly startedAt = performance.now();
  room: string | null = null;
  items: CapturedItem[] = [];
  turns: TurnLine[] = [];
  private prev: string | null = null;
  private counter = 0;
  private queue: string[] = [];
  private draining = false;
  private listeners = new Set<() => void>();

  constructor(readonly projectId: string, readonly rooms: string[], private privacyStrict: boolean, private kind: 'initial' | 'rewalk' = 'initial') {
    this.walkId = doc(collection(firestore(), 'projects', projectId, 'walks')).id;
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    this.listeners.forEach((l) => l());
  }
  get pendingCloud() {
    return this.queue.length;
  }
  now() {
    return performance.now() - this.startedAt;
  }
  private ctx(itemId?: string) {
    return { projectId: this.projectId, walkId: this.walkId, itemId };
  }

  async begin() {
    await setDoc(doc(firestore(), 'projects', this.projectId, 'walks', this.walkId), {
      kind: this.kind,
      status: 'recording',
      platform: 'web',
      capture: { source_kind: 'phone_camera', vendor: null, model: null, adapter_version: 'web-1' },
      device: { platform: 'web', model: navigator.userAgent.slice(0, 120) },
      started_at: serverTimestamp(),
      counts: { items: 0 },
    });
  }

  async end() {
    const onDevice = this.items.filter((i) => i.drafted.kind === 'on_device').length;
    await updateDoc(doc(firestore(), 'projects', this.projectId, 'walks', this.walkId), {
      status: 'ready',
      ended_at: serverTimestamp(),
      duration_s: Math.round(this.now() / 100) / 10,
      counts: { items: this.items.length, turns: this.turns.length, on_device_drafts: onDevice },
    }).catch(() => {});
  }

  /** A finished sentence from speech (or typed). `pickFrame` returns the clearest frame for that span. */
  async onSentence(
    text: string,
    startMs: number,
    endMs: number,
    pickFrame: (from: number, to: number) => Frame | null,
    pointAt?: (from: number, to: number) => Hold | null,
  ) {
    const idx = this.turns.length;
    const line: TurnLine = { idx, text, startMs, label: null, step: { kind: 'running' } };
    this.turns.push(line);
    this.emit();

    const r1 = await runTask<TurnLabel>({
      task: 'T1',
      prompt: t1Prompt({ rewalk: this.kind === 'rewalk', rooms: this.rooms, room: this.room, prev: this.prev, text }),
      schema: TurnLabelSchema,
      privacyStrict: this.privacyStrict,
      rules: () => classifyByRules(text, this.rooms, this.kind === 'rewalk'),
      context: this.ctx(),
    });
    const label = r1.data ?? classifyByRules(text, this.rooms, this.kind === 'rewalk');
    line.label = label;
    line.step = stepOf(r1);
    this.prev = text;
    if (label.room) this.room = this.rooms.find((r) => r.toLowerCase() === label.room!.toLowerCase()) ?? label.room;
    this.emit();
    void addDoc(collection(firestore(), 'projects', this.projectId, 'walks', this.walkId, 'turns'), {
      idx,
      start_ms: Math.round(startMs),
      end_ms: Math.round(endMs),
      text,
      kind: label.kind,
      room: this.room,
      claimed: label.claimed,
      stt: { engine: 'web-speech' },
    }).catch(() => {});

    if (label.kind !== 'defect') return;
    const defects = label.defects.length ? label.defects : [text];
    // A fingertip held still near this sentence marks the spot; the frame comes from the hold.
    const hold = pointAt?.(startMs, endMs) ?? null;
    const frame = hold ? pickFrame(hold.start, hold.end + 300) : pickFrame(startMs - 1500, endMs + 500);
    for (const defect of defects) await this.draft(text, defect, startMs, endMs, frame, hold);
  }

  private async draft(quote: string, defect: string, startMs: number, endMs: number, frame: Frame | null, hold: Hold | null = null) {
    const itemId = doc(collection(firestore(), 'projects', this.projectId, 'items')).id;
    const number = ++this.counter;
    const offline = deviceState().connectivity === 'offline';
    const item: CapturedItem = {
      id: itemId,
      number,
      quote,
      frame,
      draft: null,
      status: 'open',
      reviewReason: null,
      drafted: { kind: 'running' },
      precheck: { kind: 'running' },
      verify: { kind: 'queued', why: 'Checked against the photo in the cloud once there is signal' },
      offline,
      defect,
      room: this.room,
    };
    this.items.unshift(item);
    this.emit();

    if (frame && hold) {
      item.frame = { ...frame, dataUrl: await markPointer(frame.dataUrl, hold.x, hold.y) };
      item.pointer = { x: hold.x, y: hold.y };
    }
    const shown = item.frame;
    const images = shown ? [{ base64: dataUrlBase64(shown.dataUrl), mimeType: 'image/jpeg' as const }] : [];
    const r2 = await runTask<ItemDraft>({
      task: 'T2',
      prompt: t2Prompt({ quote, defect, room: this.room, rooms: this.rooms, pointed: Boolean(hold), hasPhoto: images.length > 0 }),
      images,
      schema: ItemDraftSchema,
      privacyStrict: this.privacyStrict,
      rules: () => draftByRules(quote, defect, this.room),
      context: this.ctx(itemId),
    });
    item.drafted = stepOf(r2);
    item.draft = r2.data;
    if (!item.draft) {
      item.draft = draftByRules(quote, defect, this.room);
      item.drafted = { ...item.drafted, kind: item.drafted.kind === 'queued' ? 'queued' : 'rules' };
    }
    const noModel = r2.inferenceSource === 'rules' || r2.inferenceSource === 'queued' || !r2.data;
    if (noModel) {
      item.status = 'needs_review';
      item.reviewReason = 'Drafted with rules while there was no model; it will be rewritten when signal returns.';
      item.needsRedraft = true;
    } else if ((item.draft.confidence ?? 1) < 0.5) {
      item.status = 'needs_review';
      item.reviewReason = 'Low confidence. Check the wording.';
    }
    this.emit();

    // T3: a free first opinion on the device. It can only flag; only the cloud check clears an item.
    if (images.length) {
      const r3 = await runTask<Precheck>({
        task: 'T3',
        prompt: t3Prompt({ title: item.draft.title, description: item.draft.description, pointed: Boolean(item.pointer) }),
        images,
        schema: PrecheckSchema,
        context: this.ctx(itemId),
      });
      item.precheck = { ...stepOf(r3), ok: r3.data?.frame_shows_defect, issue: r3.data?.issue ?? null };
      if (r3.data && r3.data.frame_shows_defect === false) {
        item.status = 'needs_review';
        item.reviewReason = `Checked on device: ${r3.data.issue ?? 'the photo may not show it'}`;
      }
    } else {
      item.precheck = { kind: 'skipped', why: 'No photo to check' };
    }
    this.emit();

    if (item.frame) localFrames.set(`${this.projectId}~${itemId}`, item.frame.dataUrl);
    await setDoc(doc(firestore(), 'projects', this.projectId, 'items', itemId), {
      number,
      origin_walk_id: this.walkId,
      title: item.draft.title,
      description: item.draft.description,
      action: item.draft.action,
      trade: item.draft.trade,
      room: item.draft.room ?? this.room,
      location_detail: item.draft.location_detail,
      severity: item.draft.severity,
      status: item.status,
      review_reason: item.reviewReason,
      quote,
      quote_start_s: Math.round(startMs / 100) / 10,
      quote_end_s: Math.round(endMs / 100) / 10,
      confidence: item.draft.confidence,
      evidence: frame ? { frame_gs: null, frame_url: null, t: Math.round(frame.t / 100) / 10, w: frame.w, h: frame.h, pointer: item.pointer ?? null, grounding: item.pointer ? 'pointed_only' : 'none' } : null,
      precheck: item.precheck.ok === undefined ? null : { frame_shows_defect: item.precheck.ok, issue: item.precheck.issue ?? null, inference_source: item.precheck.kind },
      verification: null,
      provenance: {
        drafted_by: { inference_source: item.drafted.kind, model: item.drafted.model ?? null, router_explain: item.drafted.why ?? null, latency_ms: Math.round(item.drafted.latencyMs ?? 0) },
        offline,
        capture_source_kind: 'phone_camera',
        platform: 'web',
      },
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    }).catch(() => {});

    if (frame || item.needsRedraft) {
      this.queue.push(itemId);
      this.emit();
      void this.drain();
    }
  }

  /** Runs queued cloud work (upload + verify) when there's signal. Safe to call any time. */
  async drain() {
    if (this.draining) return;
    this.draining = true;
    try {
      while (this.queue.length && deviceState().connectivity !== 'offline') {
        const itemId = this.queue[0];
        const item = this.items.find((i) => i.id === itemId);
        let done = true;
        if (item?.needsRedraft) done = await this.redraft(item);
        if (done && item?.frame && item.draft) done = await this.verify(item);
        if (!done) {
          // Signal dropped (or the cloud was busy) mid-task: keep it queued and say so.
          if (item) item.verify = { kind: 'queued', why: 'Checked against the photo in the cloud once there is signal' };
          this.emit();
          break;
        }
        this.queue.shift();
        this.emit();
      }
    } finally {
      this.draining = false;
    }
    if (this.queue.length && deviceState().connectivity !== 'offline') setTimeout(() => void this.drain(), 4000);
  }

  /** Signal is back: rewrite an item that was drafted with rules while no model could run. */
  private async redraft(item: CapturedItem): Promise<boolean> {
    item.drafted = { kind: 'running' };
    this.emit();
    const images = item.frame ? [{ base64: dataUrlBase64(item.frame.dataUrl), mimeType: 'image/jpeg' as const }] : [];
    const r = await runTask<ItemDraft>({
      task: 'T2',
      prompt: t2Prompt({ quote: item.quote, defect: item.defect ?? item.quote, room: item.room ?? null, rooms: this.rooms, pointed: Boolean(item.pointer), hasPhoto: images.length > 0 }),
      images,
      schema: ItemDraftSchema,
      privacyStrict: this.privacyStrict,
      context: this.ctx(item.id),
    });
    item.drafted = stepOf(r);
    if (!r.data) {
      item.drafted = { kind: 'queued', why: r.decision.explain };
      this.emit();
      return false;
    }
    item.draft = r.data;
    item.needsRedraft = false;
    item.status = (r.data.confidence ?? 1) < 0.5 ? 'needs_review' : 'open';
    item.reviewReason = item.status === 'needs_review' ? 'Low confidence. Check the wording.' : null;
    this.emit();
    await updateDoc(doc(firestore(), 'projects', this.projectId, 'items', item.id), {
      title: r.data.title,
      description: r.data.description,
      action: r.data.action,
      trade: r.data.trade,
      room: r.data.room ?? item.room ?? null,
      location_detail: r.data.location_detail,
      severity: r.data.severity,
      confidence: r.data.confidence,
      status: item.status,
      review_reason: item.reviewReason,
      'provenance.drafted_by': { inference_source: item.drafted.kind, model: item.drafted.model ?? null, router_explain: item.drafted.why ?? null, latency_ms: Math.round(item.drafted.latencyMs ?? 0), redrafted_after_offline: true },
      updated_at: serverTimestamp(),
    }).catch(() => {});
    return true;
  }

  private async verify(item: CapturedItem): Promise<boolean> {
    item.verify = { kind: 'running' };
    this.emit();
    const r4 = await runTask<ItemCheck>({
      task: 'T4',
      prompt: t4Prompt({ quote: item.quote, item: item.draft!, pointed: Boolean(item.pointer) }),
      images: [{ base64: dataUrlBase64(item.frame!.dataUrl), mimeType: 'image/jpeg' }],
      schema: ItemCheckSchema,
      cloudModelKey: 'model_cloud_vision',
      context: this.ctx(item.id),
    });
    if (r4.inferenceSource === 'queued' || r4.inferenceSource === 'skipped') return false;
    let check = r4.data;
    let step = stepOf(r4);
    if (!check && r4.error) {
      // The vision model may not be enabled in this project yet: retry once on the text model id.
      const retry = await runTask<ItemCheck>({
        task: 'T4',
        prompt: t4Prompt({ quote: item.quote, item: item.draft!, pointed: Boolean(item.pointer) }),
        images: [{ base64: dataUrlBase64(item.frame!.dataUrl), mimeType: 'image/jpeg' }],
        schema: ItemCheckSchema,
        cloudModelKey: 'model_cloud_text',
        context: this.ctx(item.id),
      });
      check = retry.data;
      step = stepOf(retry);
    }
    const ok = Boolean(check?.consistent && check?.frame_shows_defect);
    const note = check ? (check.frame_shows_defect ? (check.issues[0] ?? null) : "The frame doesn't show the defect described.") : null;
    item.verify = { ...step, ok: check ? ok : undefined, note };
    if (check) {
      item.status = ok && item.status !== 'needs_review' ? 'open' : ok ? item.status : 'needs_review';
      if (!ok) item.reviewReason = note;
    }
    this.emit();
    if (!check && deviceState().connectivity === 'offline') return false;
    if (!check && r4.error) return true; // a real error (not signal): don't loop on it; the item keeps its pill
    // Upload the photo after the check, so the pill flips as soon as the cloud answers. Skipped when nobody is
    // signed in (Storage rules need a project member); capped at 8 s so it never blocks the queue.
    const path = `projects/${this.projectId}/items/${item.id}/frame.jpg`;
    let url: string | null = null;
    if (firebaseAuth().currentUser) {
      try {
        const upload = (async () => {
          const snap = await uploadString(ref(firebaseStorage(), path), item.frame!.dataUrl, 'data_url', { contentType: 'image/jpeg' });
          return getDownloadURL(snap.ref);
        })();
        url = await Promise.race([upload, new Promise<null>((r) => setTimeout(() => r(null), 8000))]);
      } catch {
        /* the photo stays on this device */
      }
    }
    await updateDoc(doc(firestore(), 'projects', this.projectId, 'items', item.id), {
      'evidence.frame_gs': url ? path : null,
      'evidence.frame_url': url,
      verification: check
        ? { consistent: check.consistent, frame_shows_defect: check.frame_shows_defect, issues: check.issues, note, model: step.model, inference_source: 'in_cloud', at: serverTimestamp() }
        : null,
      status: item.status,
      review_reason: item.reviewReason,
      'cloud_tasks.T4': { done_key: `${item.id}:T4`, at: serverTimestamp() },
      updated_at: serverTimestamp(),
    }).catch(() => {});
    return true;
  }
}
