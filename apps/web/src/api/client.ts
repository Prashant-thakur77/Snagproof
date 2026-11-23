// Picks the data source. VITE_DATA=live (the default) talks to the FastAPI app; VITE_DATA=mock answers
// from fixtures/mock_api (tests, screenshots, offline dev). The check compares the build-time constant
// directly, so a live build drops the mock adapter and its /mock-api/ paths entirely.
import type { Api } from './api';
import { liveApi } from './live';
import { createFirebaseApi } from './firebase';
import { createMockApi, settingsFromLocation, type MockControl } from './mock';

export type DataMode = 'mock' | 'live' | 'firebase';

export const DATA_MODE: DataMode =
  import.meta.env.VITE_DATA === 'mock' ? 'mock' : import.meta.env.VITE_DATA === 'live' ? 'live' : 'firebase';

let mockControl: MockControl | null = null;

function makeApi(): Api {
  if (import.meta.env.VITE_DATA === 'live') return liveApi;
  if (import.meta.env.VITE_DATA !== 'mock') {
    // Real projects from Firestore, plus the bundled sample project.
    const { api: sample } = createMockApi(undefined, { latencyMs: 0 });
    return createFirebaseApi(sample);
  }
  const { api, control } = createMockApi(undefined, { latencyMs: 0, ...settingsFromLocation() });
  mockControl = control;
  if (typeof window !== 'undefined') {
    (window as unknown as { __snagproofMock?: MockControl }).__snagproofMock = control;
  }
  return api;
}

let current: Api = makeApi();

/** The active adapter. Screens call it through the hooks in hooks.ts. */
export const api: Api = new Proxy({} as Api, {
  get: (_t, key: keyof Api) => current[key],
});

/** Tests swap the adapter (e.g. a mock reading fixtures from disk). */
export function setApi(next: Api) {
  current = next;
}

export function getMockControl(): MockControl | null {
  return mockControl;
}
