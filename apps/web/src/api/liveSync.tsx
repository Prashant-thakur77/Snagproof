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
import { DATA_MODE } from './client';
import { useCurrentProject } from './project';

const SAMPLE = (id: string) => id.startsWith('prj_');

export function LiveSync() {
  const qc = useQueryClient();
  const { projectId } = useCurrentProject();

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
        () => refresh('items', [['items', projectId], ['item'], ['project', projectId], ['projects'], ['trades', projectId], ['walk'], ['processing']]),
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
  }, [projectId, qc]);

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
