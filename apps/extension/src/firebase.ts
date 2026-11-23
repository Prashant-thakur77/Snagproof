// Firebase for the side panel. Extensions can't run reCAPTCHA Enterprise (no web origin), so App Check
// uses its debug provider: the judge's registered debug token is entered once, kept in
// chrome.storage.local, and set on `self.FIREBASE_APPCHECK_DEBUG_TOKEN` before App Check starts.
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { CustomProvider, initializeAppCheck } from 'firebase/app-check';
import { firebaseConfig } from './shared/config';

declare global {
  // eslint-disable-next-line no-var
  var FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean | undefined;
}

const TOKEN_KEY = 'appcheckDebugToken';
let app: FirebaseApp | undefined;

export async function storedDebugToken(): Promise<string | null> {
  const got = await chrome.storage.local.get(TOKEN_KEY);
  const v = got[TOKEN_KEY];
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

export async function saveDebugToken(token: string): Promise<void> {
  await chrome.storage.local.set({ [TOKEN_KEY]: token.trim() });
}

export async function clearDebugToken(): Promise<void> {
  await chrome.storage.local.remove(TOKEN_KEY);
}

/** Starts Firebase with App Check in debug mode. Call once a token is known. */
export function startFirebase(token: string): FirebaseApp {
  if (app) return app;
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = token;
  app = initializeApp(firebaseConfig);
  initializeAppCheck(app, {
    // Never asked for a token while the debug token is set; it only satisfies the API.
    provider: new CustomProvider({
      getToken: () => Promise.reject(new Error('App Check debug token required')),
    }),
    isTokenAutoRefreshEnabled: true,
  });
  return app;
}

export function firebaseApp(): FirebaseApp | undefined {
  return app;
}
