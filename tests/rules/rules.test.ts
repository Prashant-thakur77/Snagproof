// Security rules tests against the Firestore and Storage emulators: project members only, roles respected,
// audit log server-only, sign-off guarded.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { ref, uploadString, getBytes } from 'firebase/storage';

let env: RulesTestEnvironment;
const P = 'unit-2b';

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-snagproof',
    firestore: { rules: readFileSync(resolve(__dirname, '../../firestore.rules'), 'utf8'), host: '127.0.0.1', port: 8080 },
    storage: { rules: readFileSync(resolve(__dirname, '../../storage.rules'), 'utf8'), host: '127.0.0.1', port: 9199 },
  });
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'projects', P), {
      name: 'Unit 2B',
      member_uids: ['pm', 'inspector'],
      roles: { pm: 'pm', inspector: 'inspector' },
    });
    await setDoc(doc(db, 'projects', P, 'items', 'i1'), { number: 1, title: 'Outlet cover cracked', status: 'open' });
  });
});

const db = (uid?: string) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();

describe('projects', () => {
  it('lets members read their project', async () => {
    await assertSucceeds(getDoc(doc(db('inspector'), 'projects', P)));
  });
  it('keeps strangers and signed-out users out', async () => {
    await assertFails(getDoc(doc(db('stranger'), 'projects', P)));
    await assertFails(getDoc(doc(db(), 'projects', P)));
  });
  it('lets someone create a project only as its project manager', async () => {
    await assertSucceeds(setDoc(doc(db('new'), 'projects', 'p2'), { name: 'New', member_uids: ['new'], roles: { new: 'pm' } }));
    await assertFails(setDoc(doc(db('new'), 'projects', 'p3'), { name: 'Sneaky', member_uids: ['other'], roles: { other: 'pm' } }));
  });
  it('lets only the project manager change project settings', async () => {
    await assertFails(updateDoc(doc(db('inspector'), 'projects', P), { name: 'Renamed' }));
    await assertSucceeds(updateDoc(doc(db('pm'), 'projects', P), { name: 'Renamed' }));
  });
});

describe('items', () => {
  it('lets an inspector draft items', async () => {
    await assertSucceeds(setDoc(doc(db('inspector'), 'projects', P, 'items', 'i2'), { number: 2, title: 'Knob missing', status: 'open' }));
  });
  it('blocks drafting an item that is already signed off', async () => {
    await assertFails(setDoc(doc(db('inspector'), 'projects', P, 'items', 'i3'), { number: 3, title: 'x', status: 'closed' }));
  });
  it('lets only the project manager sign off by hand', async () => {
    await assertFails(updateDoc(doc(db('inspector'), 'projects', P, 'items', 'i1'), { status: 'closed' }));
    await assertSucceeds(updateDoc(doc(db('pm'), 'projects', P, 'items', 'i1'), { status: 'closed' }));
  });
  it('lets a re-walk sign off only when the cloud confirmation said yes', async () => {
    await assertFails(
      updateDoc(doc(db('inspector'), 'projects', P, 'items', 'i1'), { status: 'closed', closure: { decision: 'signed_off', confirm: { shows_fixed: 'unclear' } } }),
    );
    await assertSucceeds(
      updateDoc(doc(db('inspector'), 'projects', P, 'items', 'i1'), { status: 'closed', closure: { decision: 'signed_off', confirm: { shows_fixed: 'yes' } } }),
    );
  });
  it('keeps strangers from editing items', async () => {
    await assertFails(updateDoc(doc(db('stranger'), 'projects', P, 'items', 'i1'), { title: 'Changed' }));
  });
});

describe('audit log and secrets', () => {
  it('never lets a client write the audit log', async () => {
    await assertFails(setDoc(doc(db('pm'), 'projects', P, 'audit', 'a1'), { change: 'forged' }));
  });
  it('keeps secrets from inspectors', async () => {
    await assertFails(getDoc(doc(db('inspector'), 'projects', P, 'secrets', 'slack')));
    await assertSucceeds(getDoc(doc(db('pm'), 'projects', P, 'secrets', 'slack')));
  });
  it('lets members log model calls on a walk', async () => {
    await assertSucceeds(setDoc(doc(db('inspector'), 'projects', P, 'walks', 'w1', 'modelCalls', 'c1'), { task: 'T2', inference_source: 'on_device' }));
  });
});

describe('storage', () => {
  it('accepts evidence photos from members and refuses strangers', async () => {
    const member = env.authenticatedContext('inspector').storage();
    const stranger = env.authenticatedContext('stranger').storage();
    const img = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
    await assertSucceeds(uploadString(ref(member, `projects/${P}/items/i1/frame.jpg`), img, 'data_url', { contentType: 'image/jpeg' }));
    await assertSucceeds(getBytes(ref(member, `projects/${P}/items/i1/frame.jpg`)));
    await assertFails(getBytes(ref(stranger, `projects/${P}/items/i1/frame.jpg`)));
    await assertFails(uploadString(ref(member, `projects/${P}/items/i1/notes.txt`), 'hello', 'raw', { contentType: 'text/plain' }));
  });
});
