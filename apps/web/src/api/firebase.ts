// The Firebase adapter: real projects, walks and items live in Firestore (written by the Android app
// and by Capture on Chrome). The bundled sample project (ids starting "prj_") is served from fixtures
// so the dashboard has something to show before the first walk. Every screen talks to the same Api.
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Timestamp,
} from 'firebase/firestore';
import { getDownloadURL, ref } from 'firebase/storage';
import { ensureSignedIn, firebaseApp, firebaseStorage, firestore } from '../firebase/app';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { ApiError, type Api } from './api';
import type {
  Channel,
  DispatchOut,
  DispatchPreviewOut,
  EvidenceOut,
  HistoryEntryOut,
  ItemCountsOut,
  ItemListOut,
  ItemOut,
  ItemPatch,
  ModelCallOut,
  ProcessingStepOut,
  ProjectOut,
  Provider,
  Stage,
  Trade,
  TradeSummaryOut,
  WalkDetailOut,
  WalkOut,
} from './types';
import { MODEL_LABEL, TRADE_LABEL } from './types';

const SEP = '~';
export const isLiveId = (id: string | undefined | null) => Boolean(id && id.includes(SEP));
const liveId = (projectId: string, docId: string) => `${projectId}${SEP}${docId}`;
function splitId(id: string): [string, string] {
  const i = id.indexOf(SEP);
  if (i < 0) throw new ApiError(404, 'This item isn’t here anymore.');
  return [id.slice(0, i), id.slice(i + 1)];
}

const iso = (v: unknown): string => {
  if (!v) return new Date(0).toISOString();
  if (typeof v === 'string') return v;
  const t = v as Timestamp;
  if (typeof t.toDate === 'function') return t.toDate().toISOString();
  if (typeof v === 'number') return new Date(v).toISOString();
  return new Date(0).toISOString();
};
const str = (v: unknown): string | null => (typeof v === 'string' && v.length ? v : null);
const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);

const TASK_STAGE: Record<string, Stage | null> = {
  T0b: 'transcribe',
  T1: 'classify_turns',
  T2: 'write_items',
  T3: 'verify',
  T4: 'verify',
  T5: 'ground_defects',
  T6: 'resolve_closures',
  T7: 'resolve_closures',
  T8: 'resolve_closures',
};

const providerOf = (src: unknown): Provider =>
  src === 'on_device' ? 'on_device' : src === 'rules' ? 'rules' : 'cloud';

const urlCache = new Map<string, Promise<string | null>>();
function storageUrl(path: string | null): Promise<string | null> {
  if (!path) return Promise.resolve(null);
  let p = urlCache.get(path);
  if (!p) {
    p = getDownloadURL(ref(firebaseStorage(), path)).catch(() => null);
    urlCache.set(path, p);
  }
  return p;
}

/** Evidence photos taken on this browser but not uploaded yet (shown from memory until they sync). */
export const localFrames = new Map<string, string>();

async function toItem(projectId: string, id: string, d: DocumentData): Promise<ItemOut> {
  const ev = (d.evidence ?? {}) as DocumentData;
  const frameUrl = str(ev.frame_url) ?? localFrames.get(id) ?? (await storageUrl(str(ev.frame_gs)));
  const evidence: EvidenceOut | null = frameUrl
    ? {
        t: num(ev.t),
        image_url: frameUrl,
        raw_url: frameUrl,
        crop_url: frameUrl,
        width: num(ev.w, 1280),
        height: num(ev.h, 960),
        defect_svg: null,
        defect_box: ev.defect_box ?? null,
        crop_box: null,
        pointer: ev.pointer ? { x: num(ev.pointer.x) * num(ev.w, 1280), y: num(ev.pointer.y) * num(ev.h, 960) } : null,
        pointing_frame: null,
        hand_box: null,
        grounding: ev.defect_box ? 'cloud_box' : ev.pointer ? 'pointed_only' : 'none',
        outline_concept: null,
      }
    : null;
  const v = d.verification as DocumentData | null | undefined;
  const drafted = (d.provenance?.drafted_by ?? {}) as DocumentData;
  const history: HistoryEntryOut[] = [
    {
      at: iso(d.created_at),
      actor: 'model',
      action: 'created',
      field: null,
      from: null,
      to: null,
      note: `Drafted ${drafted.inference_source === 'on_device' ? 'on the device' : drafted.inference_source === 'rules' ? 'with rules' : 'in the cloud'} by ${drafted.model ?? 'the model'}${drafted.latency_ms ? ` in ${(num(drafted.latency_ms) / 1000).toFixed(1)} s` : ''}${d.provenance?.offline ? ', with no signal' : ''}.`,
    },
  ];
  if (d.precheck) {
    history.push({
      at: iso(d.precheck.at ?? d.created_at),
      actor: 'model',
      action: d.precheck.frame_shows_defect ? 'verified' : 'flagged',
      field: null,
      from: null,
      to: null,
      note: d.precheck.frame_shows_defect ? 'Checked on the device: the photo shows it.' : `Checked on the device: ${d.precheck.issue ?? 'the photo may not show it'}.`,
    });
  }
  if (v) {
    history.push({
      at: iso(v.at),
      actor: 'model',
      action: v.consistent && v.frame_shows_defect !== false ? 'verified' : 'flagged',
      field: null,
      from: null,
      to: null,
      note: v.consistent && v.frame_shows_defect !== false ? `Checked in the cloud by ${v.model ?? 'Gemini'}.` : `Cloud check: ${v.note ?? (v.issues ?? [])[0] ?? 'needs a look'}.`,
    });
  }
  for (const h of (d.history ?? []) as DocumentData[]) {
    history.push({ at: iso(h.at), actor: h.actor ?? 'human', action: h.action ?? 'edited', field: h.field ?? null, from: h.from ?? null, to: h.to ?? null, note: h.note ?? null });
  }
  history.sort((a, b) => a.at.localeCompare(b.at));
  return {
    id: liveId(projectId, id),
    project_id: projectId,
    number: num(d.number, 1),
    origin_walk_id: d.origin_walk_id ? liveId(projectId, d.origin_walk_id) : '',
    point_id: null,
    turn_ids: [],
    title: str(d.title) ?? 'Untitled item',
    description: str(d.description) ?? '',
    action: str(d.action) ?? '',
    trade: (d.trade as Trade) ?? 'general',
    room: str(d.room),
    location_detail: str(d.location_detail),
    severity: d.severity ?? 'cosmetic',
    status: d.status ?? 'open',
    review_reason: str(d.review_reason),
    quote: str(d.quote),
    quote_start_s: typeof d.quote_start_s === 'number' ? d.quote_start_s : null,
    quote_end_s: typeof d.quote_end_s === 'number' ? d.quote_end_s : null,
    video_url: null,
    video_start_s: num(d.quote_start_s),
    video_end_s: num(d.quote_end_s, num(d.quote_start_s) + 4),
    confidence: typeof d.confidence === 'number' ? d.confidence : null,
    evidence,
    verification: v
      ? {
          consistent: Boolean(v.consistent) && v.frame_shows_defect !== false,
          note: str(v.note) ?? (v.issues ?? [])[0] ?? null,
          issues: v.issues ?? [],
          provider: 'cloud',
          checked_at: iso(v.at),
        }
      : null,
    closure: null,
    history,
    dispatch: d.dispatch
      ? { dispatch_id: d.dispatch.dispatch_id ?? '', trade: d.trade, company: d.dispatch.company ?? null, channel: d.dispatch.channel ?? 'outbox', sent_at: iso(d.dispatch.sent_at), times_sent: num(d.dispatch.times_sent, 1) }
      : null,
    created_at: iso(d.created_at),
    updated_at: iso(d.updated_at ?? d.created_at),
  };
}

function counts(items: ItemOut[]): ItemCountsOut {
  const open = items.filter((i) => i.status === 'open' || i.status === 'dispatched').length;
  const needs = items.filter((i) => i.status === 'needs_review').length;
  const closed = items.filter((i) => i.status === 'closed').length;
  return { todo: open + needs, open, needs_review: needs, signed_off: closed, all: items.length };
}

async function liveItems(projectId: string): Promise<ItemOut[]> {
  const snap = await getDocs(collection(firestore(), 'projects', projectId, 'items'));
  const items = await Promise.all(snap.docs.filter((d) => !d.data().dismissed_at).map((d) => toItem(projectId, d.id, d.data())));
  return items.sort((a, b) => a.number - b.number);
}

async function toProject(id: string, d: DocumentData): Promise<ProjectOut> {
  const items = await liveItems(id);
  const walks = await getDocs(collection(firestore(), 'projects', id, 'walks'));
  const last = walks.docs.map((w) => iso(w.data().started_at)).sort().at(-1) ?? null;
  return {
    id,
    name: str(d.name) ?? 'Untitled project',
    address: str(d.address),
    trades: (d.trades ?? []).map((t: DocumentData) => ({ trade: t.trade, company: t.company ?? TRADE_LABEL[t.trade as Trade], contact: t.contact ?? null, email: t.email ?? null, phone: null, slack_channel: t.slack_channel ?? null, has_slack_webhook: false })),
    keywords: d.keywords ?? [],
    rooms: d.rooms ?? [],
    counts: counts(items),
    walk_count: walks.size,
    last_walk_at: last,
    created_at: iso(d.created_at),
    updated_at: iso(d.updated_at ?? d.created_at),
  };
}

function toWalk(projectId: string, projectName: string, id: string, d: DocumentData, items: ItemOut[]): WalkOut {
  return {
    id: liveId(projectId, id),
    project_id: projectId,
    project_name: projectName,
    kind: d.kind === 'rewalk' ? 'rewalk' : 'initial',
    status: d.status === 'recording' ? 'processing' : 'ready',
    rewalk_of: null,
    job_id: null,
    recorded_at: iso(d.started_at),
    created_at: iso(d.started_at),
    updated_at: iso(d.ended_at ?? d.started_at),
    clips: [],
    stages: [],
    media: { display_mp4: null, poster: items.find((i) => i.evidence)?.evidence?.crop_url ?? null },
    duration_s: typeof d.duration_s === 'number' ? d.duration_s : null,
    fps: null,
    width: null,
    height: null,
    orientation: 'portrait',
    device: d.capture?.source_kind === 'glasses_stream' ? 'glasses' : 'phone',
    error: null,
    counts: {
      items: items.length,
      points: 0,
      turns: num(d.counts?.turns),
      needs_review: items.filter((i) => i.status === 'needs_review').length,
      signed_off: items.filter((i) => i.status === 'closed').length,
      still_open: 0,
      not_checked: 0,
    },
  };
}

async function modelCallsFor(projectId: string, walkDocId: string): Promise<ModelCallOut[]> {
  const snap = await getDocs(query(collection(firestore(), 'projects', projectId, 'walks', walkDocId, 'modelCalls'), orderBy('at', 'asc')));
  return snap.docs.map((c) => {
    const d = c.data();
    const model = String(d.model ?? '');
    return {
      id: c.id,
      walk_id: liveId(projectId, walkDocId),
      item_id: d.item_id ? liveId(projectId, d.item_id) : null,
      stage: TASK_STAGE[d.task] ?? null,
      model,
      model_label: `${MODEL_LABEL[model] ?? model}${d.task ? `, ${d.task}` : ''}`,
      provider: providerOf(d.inference_source),
      latency_ms: num(d.latency_ms),
      tokens_in: typeof d.tokens_in_est === 'number' ? d.tokens_in_est : null,
      tokens_out: typeof d.tokens_out_est === 'number' ? d.tokens_out_est : null,
      frames: null,
      est_cost_usd: num(d.est_cost_usd),
      cached: false,
      ok: d.ok !== false,
      error: str(d.error_code),
      started_at: iso(d.at),
    };
  });
}

const CHANNEL_LINE = 'Copy a link to share.';

function tradeSummaries(items: ItemOut[], project: ProjectOut): TradeSummaryOut[] {
  const by = new Map<Trade, ItemOut[]>();
  for (const i of items) by.set(i.trade, [...(by.get(i.trade) ?? []), i]);
  return [...by.entries()].map(([trade, list]) => {
    const contact = project.trades.find((t) => t.trade === trade) ?? null;
    const toReview = list.filter((i) => i.status === 'needs_review').length;
    const toSend = list.filter((i) => i.status === 'open').length;
    const sent = list.filter((i) => i.status === 'dispatched').length;
    return {
      trade,
      company: contact?.company ?? null,
      contact,
      to_review: toReview,
      to_send: toSend,
      sent,
      caught_up: toReview + toSend === 0,
      effective_channel: 'outbox' as Channel,
      effective_channel_label: CHANNEL_LINE,
      open_count: toSend + sent,
      needs_review_count: toReview,
      signed_off_count: list.filter((i) => i.status === 'closed').length,
      last_sent_at: list.map((i) => i.dispatch?.sent_at ?? '').sort().at(-1) || null,
    };
  });
}

function itemUrl(id: string) {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://snagproof-hybrid.web.app';
  return `${origin}/items/${encodeURIComponent(id)}`;
}

/** Wraps the sample adapter: sample ids go there, everything else to Firestore. */
export function createFirebaseApi(sample: Api): Api {
  async function myProjects(): Promise<ProjectOut[]> {
    try {
      const user = await ensureSignedIn();
      const snap = await getDocs(query(collection(firestore(), 'projects'), where('member_uids', 'array-contains', user.uid)));
      return Promise.all(snap.docs.map((d) => toProject(d.id, d.data())));
    } catch {
      return [];
    }
  }

  async function projectFor(projectId: string): Promise<ProjectOut> {
    const snap = await getDoc(doc(firestore(), 'projects', projectId));
    if (!snap.exists()) throw new ApiError(404, 'This project isn’t here anymore.');
    return toProject(projectId, snap.data());
  }

  async function getLiveItem(id: string): Promise<ItemOut> {
    const [p, i] = splitId(id);
    const snap = await getDoc(doc(firestore(), 'projects', p, 'items', i));
    if (!snap.exists()) throw new ApiError(404, 'This item isn’t here anymore.');
    return toItem(p, i, snap.data());
  }

  const api: Api = {
    health: async () => ({ ok: true, version: 'firebase', demo_mode: false, reasoning_provider: 'firebase', time: new Date().toISOString() }),

    async projects() {
      const [live, samples] = await Promise.all([myProjects(), sample.projects().catch(() => ({ projects: [] }))]);
      return { projects: [...live, ...samples.projects] };
    },

    project: (id) => (isLiveId(id) || !id.startsWith('prj_') ? projectFor(id) : sample.project(id)),

    async items(projectId, filters) {
      if (projectId.startsWith('prj_')) return sample.items(projectId, filters);
      const items = await liveItems(projectId);
      const facets: ItemListOut['facets'] = { trade: {}, severity: {}, room: {}, status: {} };
      for (const i of items) {
        facets.trade[i.trade] = (facets.trade[i.trade] ?? 0) + 1;
        facets.severity[i.severity] = (facets.severity[i.severity] ?? 0) + 1;
        if (i.room) facets.room[i.room] = (facets.room[i.room] ?? 0) + 1;
        facets.status[i.status] = (facets.status[i.status] ?? 0) + 1;
      }
      return { project_id: projectId, items, facets, counts: counts(items), total: items.length };
    },

    item: (id) => (isLiveId(id) ? getLiveItem(id) : sample.item(id)),

    async patchItem(id, patch: ItemPatch) {
      if (!isLiveId(id)) return sample.patchItem(id, patch);
      const [p, i] = splitId(id);
      const before = await getLiveItem(id);
      const changes = Object.entries(patch).filter(([, v]) => v !== undefined);
      const history = changes
        .filter(([k]) => k !== 'note')
        .map(([k, v]) => ({ at: new Date().toISOString(), actor: 'human', action: k === 'status' ? 'status_changed' : 'edited', field: k, from: String((before as unknown as Record<string, unknown>)[k] ?? ''), to: String(v ?? ''), note: patch.note ?? null }));
      const snap = await getDoc(doc(firestore(), 'projects', p, 'items', i));
      await updateDoc(doc(firestore(), 'projects', p, 'items', i), {
        ...Object.fromEntries(changes.filter(([k]) => k !== 'note')),
        history: [...((snap.data()?.history as unknown[]) ?? []), ...history],
        updated_at: serverTimestamp(),
      });
      return getLiveItem(id);
    },

    async dismissItem(id) {
      if (!isLiveId(id)) return sample.dismissItem(id);
      const [p, i] = splitId(id);
      await updateDoc(doc(firestore(), 'projects', p, 'items', i), { dismissed_at: serverTimestamp() });
    },

    async shareItem(id) {
      if (!isLiveId(id)) return sample.shareItem(id);
      return { token: id, url: itemUrl(id) };
    },

    share: (token) => sample.share(token),

    async walks(projectId) {
      const sampleWalks = projectId && !projectId.startsWith('prj_') ? { walks: [] } : await sample.walks(projectId).catch(() => ({ walks: [] }));
      const projects = projectId ? (projectId.startsWith('prj_') ? [] : [await projectFor(projectId)]) : await myProjects();
      const live: WalkOut[] = [];
      for (const p of projects) {
        const items = await liveItems(p.id);
        const snap = await getDocs(collection(firestore(), 'projects', p.id, 'walks'));
        for (const w of snap.docs) {
          live.push(toWalk(p.id, p.name, w.id, w.data(), items.filter((i) => i.origin_walk_id === liveId(p.id, w.id))));
        }
      }
      live.sort((a, b) => b.created_at.localeCompare(a.created_at));
      return { walks: [...live, ...sampleWalks.walks] };
    },

    async walk(id): Promise<WalkDetailOut> {
      if (!isLiveId(id)) return sample.walk(id);
      const [p, w] = splitId(id);
      const project = await projectFor(p);
      const snap = await getDoc(doc(firestore(), 'projects', p, 'walks', w));
      if (!snap.exists()) throw new ApiError(404, 'This walk isn’t here anymore.');
      const items = (await liveItems(p)).filter((i) => i.origin_walk_id === id);
      const turnsSnap = await getDocs(query(collection(firestore(), 'projects', p, 'walks', w, 'turns'), orderBy('idx', 'asc'))).catch(() => null);
      const turns = (turnsSnap?.docs ?? []).map((t) => {
        const d = t.data();
        return { id: t.id, walk_id: id, idx: num(d.idx), start_ms: num(d.start_ms), end_ms: num(d.end_ms), text: String(d.text ?? ''), kind: d.kind ?? 'other', room: str(d.room), claimed: d.claimed ?? null, item_ids: (d.item_ids ?? []).map((x: string) => liveId(p, x)) };
      });
      return { walk: toWalk(p, project.name, w, snap.data(), items), turns, points: [], items };
    },

    async overlay(id) {
      if (!isLiveId(id)) return sample.overlay(id);
      const detail = await api.walk(id);
      return {
        walk_id: id,
        fps: 10,
        width: 1280,
        height: 960,
        duration_s: detail.walk.duration_s ?? 0,
        frames: [],
        events: detail.items.map((i) => ({ t: i.quote_start_s ?? 0, item_id: i.id, number: i.number })),
      };
    },

    async progress(walkId) {
      if (!isLiveId(walkId)) return sample.progress(walkId);
      const detail = await api.walk(walkId);
      const now = new Date().toISOString();
      return {
        job_id: walkId,
        walk_id: walkId,
        kind: 'process_walk',
        status: 'done',
        walk_status: 'ready',
        attempts: 1,
        stage: null,
        stages: [],
        progress: 1,
        message: null,
        items_so_far: detail.items.map((i) => ({ id: i.id, number: i.number, title: i.title, crop_url: i.evidence?.crop_url ?? null })),
        items_expected: detail.items.length,
        error: null,
        created_at: detail.walk.created_at,
        started_at: detail.walk.created_at,
        finished_at: now,
        updated_at: now,
      };
    },

    retryWalk: (walkId) => (isLiveId(walkId) ? api.progress(walkId) : sample.retryWalk(walkId)),

    async modelCalls(walkId) {
      if (!isLiveId(walkId)) return sample.modelCalls(walkId);
      const [p, w] = splitId(walkId);
      return { walk_id: walkId, calls: await modelCallsFor(p, w) };
    },

    async processing(walkId) {
      if (!isLiveId(walkId)) return sample.processing(walkId);
      const [p, w] = splitId(walkId);
      const detail = await api.walk(walkId);
      const calls = await modelCallsFor(p, w);
      const byStage = new Map<Stage, ModelCallOut[]>();
      for (const c of calls) if (c.stage) byStage.set(c.stage, [...(byStage.get(c.stage) ?? []), c]);
      const TITLES: Partial<Record<Stage, string>> = {
        transcribe: 'Listening to the walk',
        classify_turns: 'Sorting what was said',
        write_items: 'Writing items',
        verify: 'Checking each item against its photo',
        ground_defects: 'Outlining each defect',
        resolve_closures: 'Checking what was fixed',
      };
      const steps: ProcessingStepOut[] = [...byStage.entries()].map(([stage, list]) => {
        const onDevice = list.filter((c) => c.provider === 'on_device').length;
        return {
          stage,
          title: TITLES[stage] ?? stage,
          model_label: [...new Set(list.map((c) => MODEL_LABEL[c.model] ?? c.model))].join(' + '),
          provider: onDevice === list.length ? 'on_device' : onDevice === 0 ? 'cloud' : null,
          detail: `${onDevice} of ${list.length} ran on the device; median ${Math.round([...list].sort((a, b) => a.latency_ms - b.latency_ms)[Math.floor(list.length / 2)]?.latency_ms ?? 0)} ms.`,
          duration_ms: list.reduce((s, c) => s + c.latency_ms, 0),
          calls: list.length,
          fallback_calls: 0,
          cost_usd: list.reduce((s, c) => s + c.est_cost_usd, 0),
        };
      });
      return {
        walk_id: walkId,
        kind: detail.walk.kind,
        status: 'ready',
        total_duration_ms: steps.reduce((s, x) => s + x.duration_ms, 0),
        total_cost_usd: calls.reduce((s, c) => s + c.est_cost_usd, 0),
        models_used: [...new Set(calls.map((c) => c.model))],
        steps,
        calls,
        eval: null,
      };
    },

    rewalkSummary: (walkId) => (isLiveId(walkId) ? Promise.reject(new ApiError(404, 'There’s no re-walk summary for this walk.')) : sample.rewalkSummary(walkId)),

    async upload(projectId, req, onProgress) {
      if (projectId.startsWith('prj_')) return sample.upload(projectId, req, onProgress);
      throw new ApiError(400, 'Record walks with Capture on this device or the Android app.');
    },

    async trades(projectId) {
      if (projectId.startsWith('prj_')) return sample.trades(projectId);
      const [project, items] = await Promise.all([projectFor(projectId), liveItems(projectId)]);
      return { project_id: projectId, trades: tradeSummaries(items, project) };
    },

    async dispatchPreview(projectId, trade, channel): Promise<DispatchPreviewOut> {
      if (projectId.startsWith('prj_')) return sample.dispatchPreview(projectId, trade, channel);
      const [project, items] = await Promise.all([projectFor(projectId), liveItems(projectId)]);
      const mine = items.filter((i) => i.trade === trade);
      const toSend = mine.filter((i) => i.status === 'open');
      const contact = project.trades.find((t) => t.trade === trade) ?? null;
      const heading = `${project.name}: ${toSend.length} ${TRADE_LABEL[trade].toLowerCase()} ${toSend.length === 1 ? 'item' : 'items'}`;
      const lines = toSend.map((i) => ({ item_id: i.id, number: i.number, title: i.title, line: [i.room, i.location_detail].filter(Boolean).join(', ') + (i.action ? `. ${i.action}.` : '.'), url: itemUrl(i.id) }));
      const text = [heading, ...lines.map((l) => `${l.number}. ${l.title}\n${l.line}\nView item: ${l.url}`)].join('\n\n');
      return {
        project_id: projectId,
        trade,
        contact,
        channel: 'outbox',
        channel_reason: null,
        effective_channel: 'outbox',
        effective_channel_label: CHANNEL_LINE,
        channels: [{ channel: 'outbox', available: true, destination: null, reason: null, label: CHANNEL_LINE }],
        to_review: mine.filter((i) => i.status === 'needs_review').map((i) => ({ item_id: i.id, number: i.number, title: i.title })),
        already_sent: mine.filter((i) => i.status === 'dispatched').map((i) => ({ item_id: i.id, number: i.number, title: i.title, sent_at: i.dispatch?.sent_at ?? i.updated_at, channel: 'outbox' as Channel })),
        heading,
        lines,
        subject: heading,
        message_text: text,
        slack_text: text,
        item_ids: toSend.map((i) => i.id),
      };
    },

    async dispatches(projectId, trade) {
      if (projectId.startsWith('prj_')) return sample.dispatches(projectId, trade);
      const snap = await getDocs(query(collection(firestore(), 'projects', projectId, 'dispatches'), where('trade', '==', trade)));
      return {
        project_id: projectId,
        trade,
        dispatches: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DispatchOut, 'id'>), sent_at: iso(d.data().sent_at) })),
      };
    },

    async dispatch(projectId, trade, body): Promise<DispatchOut> {
      if (projectId.startsWith('prj_')) return sample.dispatch(projectId, trade, body);
      // Preferred path: the dispatchToTrade Cloud Function (App Check enforced, single-use token). It checks
      // membership and item status on the server, posts to Slack when the project has a webhook, writes the
      // dispatch and marks the items sent. If it can't be reached (offline), fall back to a direct write.
      try {
        const call = httpsCallable<
          { projectId: string; trade: string; itemIds: string[] },
          { ok: boolean; channel: 'slack' | 'outbox'; summary: string; text: string; dispatch_id: string; item_ids: string[]; error: string | null }
        >(getFunctions(firebaseApp(), 'us-central1'), 'dispatchToTrade', { limitedUseAppCheckTokens: true });
        const ids = body.item_ids.map((id) => (isLiveId(id) ? splitId(id)[1] : id));
        const { data } = await call({ projectId, trade, itemIds: ids });
        return {
          id: data.dispatch_id,
          project_id: projectId,
          trade,
          company: null,
          channel: data.channel,
          channel_label: data.channel === 'slack' ? 'Slack' : 'Copy link',
          summary: data.summary,
          destination: null,
          item_ids: data.item_ids.map((i) => liveId(projectId, i)),
          sent_at: new Date().toISOString(),
          ok: data.ok,
          error: data.error,
          payload: { text: data.text },
        };
      } catch {
        /* fall through to the direct write */
      }
      const preview = await api.dispatchPreview(projectId, trade);
      const ids = body.item_ids;
      const summary = `Copied a link for ${ids.length} ${ids.length === 1 ? 'item' : 'items'}`;
      const sentAt = new Date().toISOString();
      const out: Omit<DispatchOut, 'id'> = {
        project_id: projectId,
        trade,
        company: preview.contact?.company ?? null,
        channel: 'outbox',
        channel_label: 'Copy link',
        summary,
        destination: null,
        item_ids: ids,
        sent_at: sentAt,
        ok: true,
        error: null,
        payload: { text: preview.message_text },
      };
      const ref0 = await addDoc(collection(firestore(), 'projects', projectId, 'dispatches'), out);
      const batch = writeBatch(firestore());
      for (const id of ids) {
        const [p, i] = splitId(id);
        batch.update(doc(firestore(), 'projects', p, 'items', i), { status: 'dispatched', dispatch: { dispatch_id: ref0.id, channel: 'outbox', sent_at: sentAt, times_sent: 1 }, updated_at: serverTimestamp() });
      }
      await batch.commit();
      return { id: ref0.id, ...out };
    },

    async approveAndSend(itemId, channel) {
      if (!isLiveId(itemId)) return sample.approveAndSend(itemId, channel);
      const item = await api.patchItem(itemId, { status: 'open', note: 'Approved by the project manager.' });
      return api.dispatch(item.project_id, item.trade, { item_ids: [itemId], channel: 'outbox' });
    },
  };
  return api;
}

/** Creates the signed-in person's own project on first use. */
export async function ensureOwnProject(): Promise<string> {
  const user = await ensureSignedIn().catch((e) => {
    throw Object.assign(new Error(`sign-in: ${e?.code ?? e}`), { code: e?.code });
  });
  const id = `demo-${user.uid}`;
  const refDoc = doc(firestore(), 'projects', id);
  const snap = await getDoc(refDoc).catch(() => null);
  if (!snap?.exists()) {
    await setDoc(refDoc, {
      name: 'My first unit',
      rooms: ['Kitchen', 'Bathroom', 'Bedroom', 'Hallway', 'Living room'],
      keywords: [],
      member_uids: [user.uid],
      roles: { [user.uid]: 'pm' },
      privacy_strict: false,
      trades: [],
      created_at: serverTimestamp(),
    }).catch((e) => {
      throw Object.assign(new Error(`create project: ${e?.code ?? e}`), { code: e?.code });
    });
  }
  return id;
}
