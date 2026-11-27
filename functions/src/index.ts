import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, type DocumentData } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentCreated, onDocumentWrittenWithAuthContext } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { diffItem } from './audit';
import { countItems } from './counts';
import { buildTradeMessage, dispatchSummary, type MessageItem } from './message';

initializeApp();
setGlobalOptions({ region: 'us-central1', maxInstances: 10 });

const db = () => getFirestore();

/** Audit entries for changed item fields, then the project's item counts. */
export const onItemWritten = onDocumentWrittenWithAuthContext('projects/{p}/items/{i}', async (event) => {
  const { p, i } = event.params;
  const before = event.data?.before.exists ? (event.data.before.data() as Record<string, unknown>) : undefined;
  const after = event.data?.after.exists ? (event.data.after.data() as Record<string, unknown>) : undefined;
  const changes = diffItem(before, after);
  // Admin SDK writes (this codebase, scripts) arrive as service_account; TTL and similar as system.
  const endUser = event.authType !== 'service_account' && event.authType !== 'system';
  const source = endUser ? 'client' : 'function';

  const projectRef = db().doc(`projects/${p}`);
  const batch = db().batch();
  for (const c of changes) {
    batch.create(projectRef.collection('audit').doc(), {
      at: FieldValue.serverTimestamp(),
      item_id: i,
      field: c.field,
      from: c.from ?? null,
      to: c.to ?? null,
      change: { field: c.field, from: c.from ?? null, to: c.to ?? null },
      actor_uid: endUser && event.authId ? event.authId : null,
      auth_type: event.authType ?? null,
      source,
      event_id: event.id,
    });
  }

  const touchesCounts = changes.some((c) => c.field === 'created' || c.field === 'deleted' || c.field === 'status')
    || (before?.dismissed_at ?? null) !== (after?.dismissed_at ?? null);
  if (touchesCounts) {
    const snap = await projectRef.collection('items').select('status', 'dismissed_at').get();
    const counts = countItems(snap.docs.map((d) => d.data()));
    const project = await projectRef.get();
    if (project.exists) batch.set(projectRef, { counts, counts_updated_at: FieldValue.serverTimestamp() }, { merge: true });
  }
  if (changes.length || touchesCounts) await batch.commit();
});

/** Per-walk processing totals for the "How this walk was processed" screens. */
export const onModelCallCreated = onDocumentCreated('projects/{p}/walks/{w}/modelCalls/{c}', async (event) => {
  const d = event.data?.data();
  if (!d) return;
  const source = d.inference_source === 'on_device' || d.inference_source === 'in_cloud' || d.inference_source === 'rules' ? d.inference_source : null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const stats: Record<string, FieldValue> = {
    calls: FieldValue.increment(1),
    est_cost_usd: FieldValue.increment(num(d.est_cost_usd)),
    latency_ms_sum: FieldValue.increment(num(d.latency_ms)),
  };
  if (source) stats[source] = FieldValue.increment(1);
  await db().doc(`projects/${event.params.p}/walks/${event.params.w}`).set({ stats }, { merge: true });
});

interface DispatchInput {
  projectId?: unknown;
  trade?: unknown;
  itemIds?: unknown;
}

async function postToSlack(webhookUrl: string, text: string): Promise<{ ok: boolean; error: string | null }> {
  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.text()).trim();
    if (res.ok && body === 'ok') return { ok: true, error: null };
    return { ok: false, error: body || `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Sends a trade its open items: Slack when the project has a webhook, otherwise text for "Copy link". */
export const dispatchToTrade = onCall({ enforceAppCheck: true, consumeAppCheckToken: true }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in to send items.');
  const { projectId, trade, itemIds } = (request.data ?? {}) as DispatchInput;
  if (typeof projectId !== 'string' || !projectId || projectId.includes('/')) throw new HttpsError('invalid-argument', 'projectId is required.');
  if (typeof trade !== 'string' || !trade) throw new HttpsError('invalid-argument', 'trade is required.');
  if (!Array.isArray(itemIds) || !itemIds.length || itemIds.length > 200 || !itemIds.every((x) => typeof x === 'string' && x && !x.includes('/'))) {
    throw new HttpsError('invalid-argument', 'itemIds must be 1 to 200 item ids.');
  }

  const projectRef = db().doc(`projects/${projectId}`);
  const project = await projectRef.get();
  const pd = project.data();
  const role = pd?.roles?.[uid];
  if (!project.exists || !(pd?.member_uids ?? []).includes(uid) || (role !== 'pm' && role !== 'inspector')) {
    throw new HttpsError('permission-denied', 'Only project managers and inspectors on this project can send items.');
  }

  const ids = [...new Set(itemIds as string[])];
  const snaps = await db().getAll(...ids.map((id) => projectRef.collection('items').doc(id)));
  const eligible = snaps.filter((s) => {
    const d = s.data();
    return s.exists && d && d.trade === trade && !d.dismissed_at && (d.status === 'open' || d.status === 'dispatched');
  });
  if (!eligible.length) throw new HttpsError('failed-precondition', 'None of these items can be sent to this trade.');

  const items: (MessageItem & { data: DocumentData })[] = eligible.map((s) => {
    const d = s.data() as DocumentData;
    return { id: s.id, number: Number(d.number) || 0, title: String(d.title ?? ''), room: d.room ?? null, location_detail: d.location_detail ?? null, action: d.action ?? null, data: d };
  });
  const message = buildTradeMessage(projectId, String(pd?.name ?? 'Project'), trade, items);

  const secret = await projectRef.collection('secrets').doc('slack').get();
  const webhook = typeof secret.data()?.webhook_url === 'string' ? (secret.data()!.webhook_url as string).trim() : '';
  const channel: 'slack' | 'outbox' = webhook.startsWith('https://hooks.slack.com/') ? 'slack' : 'outbox';
  const result = channel === 'slack' ? await postToSlack(webhook, message.text) : { ok: true, error: null };
  const summary = dispatchSummary(channel, items.length, result.ok, result.error);
  const sentAt = new Date().toISOString();

  const dispatchRef = projectRef.collection('dispatches').doc();
  const batch = db().batch();
  batch.create(dispatchRef, {
    project_id: projectId,
    trade,
    item_ids: items.map((i) => `${projectId}~${i.id}`),
    channel,
    channel_label: channel === 'slack' ? 'Slack' : 'Copy link',
    destination: null,
    sent_at: sentAt,
    ok: result.ok,
    error: result.error,
    summary,
    payload: { text: message.text },
    sent_by: uid,
    created_at: FieldValue.serverTimestamp(),
  });
  if (result.ok) {
    for (const i of items) {
      batch.update(projectRef.collection('items').doc(i.id), {
        status: 'dispatched',
        dispatch: { dispatch_id: dispatchRef.id, channel, sent_at: sentAt, times_sent: (Number(i.data.dispatch?.times_sent) || 0) + 1 },
        history: FieldValue.arrayUnion({ at: sentAt, actor: 'system', action: 'dispatched', field: null, from: null, to: null, note: summary }),
        updated_at: FieldValue.serverTimestamp(),
      });
    }
  }
  await batch.commit();
  logger.info('dispatchToTrade', { projectId, trade, channel, ok: result.ok, count: items.length });

  return { ok: result.ok, channel, summary, text: message.text, dispatch_id: dispatchRef.id, item_ids: items.map((i) => i.id), error: result.error };
});
