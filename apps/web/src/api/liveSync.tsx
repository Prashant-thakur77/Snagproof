// Real-time sync: Firestore snapshot listeners on the current project's items, walks and dispatches.
// When anything changes (an item drafted on an Android phone, a cloud check finishing, a teammate's edit),
// the matching react-query caches are invalidated, so every open screen refreshes by itself.
// Remote Config real-time updates are applied the same way, so a routing change from the console
// (say, forcing every task to the cloud) reaches open tabs without a reload.
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { collection, onSnapshot } from 'firebase/firestore';
import { activate, onConfigUpdate } from 'firebase/remote-config';
import { firestore, loadRemoteConfig, remoteConfig } from '../firebase/app';
import { setRemoteConfig } from '../ai/device';
import { useToast } from '../components';
import { DATA_MODE } from './client';
import { useCurrentProject } from './project';

const SAMPLE = (id: string) => id.startsWith('prj_');

/** Client-side navigation without a router hook: data routers follow popstate. */
function go(path: string) {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function LiveSync() {
  const qc = useQueryClient();
  const { projectId } = useCurrentProject();
  const toast = useToast();

  useEffect(() => {
    if (DATA_MODE !== 'firebase' || !projectId || SAMPLE(projectId)) return;
    const db = firestore();
    let first = { items: true, walks: true, dispatches: true };
    const refresh = (what: keyof typeof first, keys: string[][]) => {
      // The first snapshot is the initial load the screens already fetched.
      if (first[what]) {
        first = { ...first, [what]: false };
        return;
      }
      for (const key of keys) void qc.invalidateQueries({ queryKey: key });
    };
    const unsubs = [
      onSnapshot(
        collection(db, 'projects', projectId, 'items'),
        { includeMetadataChanges: false },
        (snap) => {
          const wasFirst = first.items;
          refresh('items', [['items', projectId], ['item'], ['project', projectId], ['projects'], ['trades', projectId], ['walk'], ['processing']]);
          if (wasFirst) return;
          // Items another device just synced (this device's own writes are still pending, so they're skipped).
          const fresh = snap
            .docChanges()
            .filter((c) => c.type === 'added' && !c.doc.metadata.hasPendingWrites)
            .map((c) => ({ id: c.doc.id, number: Number(c.doc.data().number ?? 0), title: String(c.doc.data().title ?? 'New item') }));
          if (fresh.length === 1) {
            const it = fresh[0];
            toast.show(`New from the field: #${it.number} ${it.title}`, {
              tone: 'info',
              durationMs: 6000,
              action: { label: 'Open', onClick: () => go(`/items/${encodeURIComponent(`${projectId}~${it.id}`)}`) },
            });
          } else if (fresh.length > 1) {
            toast.show(`${fresh.length} new items from the field`, { tone: 'info', durationMs: 6000, action: { label: 'View', onClick: () => go('/app') } });
          }
        },
        () => {},
      ),
      onSnapshot(
        collection(db, 'projects', projectId, 'walks'),
        () => refresh('walks', [['walks'], ['walk'], ['project', projectId], ['processing'], ['modelCalls']]),
        () => {},
      ),
      onSnapshot(
        collection(db, 'projects', projectId, 'dispatches'),
        () => refresh('dispatches', [['dispatches', projectId], ['dispatchPreview', projectId], ['trades', projectId], ['items', projectId]]),
        () => {},
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [projectId, qc, toast]);

  useEffect(() => {
    if (DATA_MODE !== 'firebase') return;
    void loadRemoteConfig().then(setRemoteConfig);
    let stop: (() => void) | undefined;
    try {
      stop = onConfigUpdate(remoteConfig(), {
        next: async () => {
          await activate(remoteConfig());
          setRemoteConfig(await loadRemoteConfig());
        },
        error: () => {},
        complete: () => {},
      });
    } catch {
      /* real-time Remote Config needs a connection; the fetched values still apply */
    }
    return () => stop?.();
  }, []);

  return null;
}
