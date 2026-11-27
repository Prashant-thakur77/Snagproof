// Runs against the Firestore + Functions emulators:
//   firebase emulators:exec --project demo-snagproof --only firestore,functions "npm --prefix functions run test:emulator"
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Run this test inside firebase emulators:exec.');

initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? 'demo-snagproof' });
const db = getFirestore();

async function waitFor<T>(fn: () => Promise<T | undefined>, ms = 30_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v !== undefined) return v;
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 250));
  }
}

describe('onItemWritten', () => {
  it('writes audit entries and recomputes counts', async () => {
    const p = `audit-${Date.now()}`;
    const project = db.doc(`projects/${p}`);
    await project.set({ name: 'Emulator test', member_uids: ['u1'], roles: { u1: 'pm' }, rooms: ['Kitchen'], trades: [] });
    const item = project.collection('items').doc('i1');
    await item.set({ number: 1, title: 'Outlet cover cracked', trade: 'electrical', room: 'Kitchen', severity: 'minor', status: 'open' });

    const counts = await waitFor(async () => (await project.get()).data()?.counts);
    expect(counts).toEqual({ todo: 1, open: 1, needs_review: 0, signed_off: 0, all: 1 });
    const created = await waitFor(async () => {
      const s = await project.collection('audit').where('field', '==', 'created').get();
      return s.empty ? undefined : s.docs[0].data();
    });
    expect(created).toMatchObject({ item_id: 'i1', to: 'open' });

    await item.update({ status: 'closed', title: 'Outlet cover replaced', updated_at: new Date() });
    const fields = await waitFor(async () => {
      const s = await project.collection('audit').get();
      return s.size >= 3 ? s.docs.map((d) => d.data().field).sort() : undefined;
    });
    expect(fields).toEqual(['created', 'status', 'title']);
    const after = await waitFor(async () => {
      const c = (await project.get()).data()?.counts;
      return c?.signed_off === 1 ? c : undefined;
    });
    expect(after).toEqual({ todo: 0, open: 0, needs_review: 0, signed_off: 1, all: 1 });
  });
});

describe('onModelCallCreated', () => {
  it('adds the call to the walk stats', async () => {
    const walk = db.doc(`projects/stats-${Date.now()}/walks/w1`);
    await walk.set({ status: 'recording' });
    await walk.collection('modelCalls').add({ task: 'T2', inference_source: 'on_device', latency_ms: 120, est_cost_usd: 0 });
    await walk.collection('modelCalls').add({ task: 'T5', inference_source: 'in_cloud', latency_ms: 900, est_cost_usd: 0.0004 });
    const stats = await waitFor(async () => {
      const s = (await walk.get()).data()?.stats;
      return s?.calls === 2 ? s : undefined;
    });
    expect(stats).toMatchObject({ calls: 2, on_device: 1, in_cloud: 1, latency_ms_sum: 1020 });
    expect(stats.est_cost_usd).toBeCloseTo(0.0004);
  });
});

describe('dispatchToTrade', () => {
  it('sends open items for one trade as a copy-link message and marks them dispatched', async () => {
    // The Functions emulator skips ID token signature checks, so an unsigned token stands in for a signed-in user.
    const localId = `u${Date.now()}`;
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const projectId = process.env.GCLOUD_PROJECT ?? 'demo-snagproof';
    const idToken = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ iss: `https://securetoken.google.com/${projectId}`, aud: projectId, sub: localId, user_id: localId, iat: now, exp: now + 3600, auth_time: now, firebase: { sign_in_provider: 'anonymous', identities: {} } })}.`;
    const p = `demo-${localId}`;
    const project = db.doc(`projects/${p}`);
    await project.set({ name: 'Maple Court', member_uids: [localId], roles: { [localId]: 'pm' }, rooms: [], trades: [] });
    const items = project.collection('items');
    await items.doc('a').set({ number: 2, title: 'Outlet cover cracked', trade: 'electrical', room: 'Kitchen', action: 'Replace the cover plate', status: 'open' });
    await items.doc('b').set({ number: 3, title: 'Switch loose', trade: 'electrical', room: 'Hall', status: 'needs_review' });
    await items.doc('c').set({ number: 4, title: 'Tap drips', trade: 'plumbing', room: 'Bath', status: 'open' });

    const res = await fetch(`http://127.0.0.1:5001/${projectId}/us-central1/dispatchToTrade`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
        'X-Firebase-AppCheck': `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: '1:0:web:test', app_id: '1:0:web:test', aud: [`projects/${projectId}`], iss: 'https://firebaseappcheck.googleapis.com/0', iat: now, exp: now + 3600 })}.`,
      },
      body: JSON.stringify({ data: { projectId: p, trade: 'electrical', itemIds: ['a', 'b', 'c'] } }),
    });
    const body = (await res.json()) as { result?: { ok: boolean; channel: string; summary: string; text: string; dispatch_id: string; item_ids: string[] }; error?: unknown };
    expect(body.error).toBeUndefined();
    expect(body.result).toMatchObject({ ok: true, channel: 'outbox', summary: 'Copied a link for 1 item', item_ids: ['a'] });
    expect(body.result!.text.startsWith('Maple Court: 1 electrical item\n\n2. Outlet cover cracked\nKitchen. Replace the cover plate.')).toBe(true);
    const a = (await items.doc('a').get()).data()!;
    expect(a.status).toBe('dispatched');
    expect(a.dispatch).toMatchObject({ dispatch_id: body.result!.dispatch_id, channel: 'outbox', times_sent: 1 });
    expect((await items.doc('b').get()).data()!.status).toBe('needs_review');
    const d = (await project.collection('dispatches').doc(body.result!.dispatch_id).get()).data()!;
    expect(d).toMatchObject({ trade: 'electrical', channel: 'outbox', ok: true, item_ids: [`${p}~a`] });
  });
});
