// Firebase bootstrap for the web app: App Check first (Firebase AI Logic enforces it), then Auth,
// Firestore with an offline cache, Storage and Remote Config.
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import { getAuth, signInAnonymously, type Auth, type User } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import {
  getRemoteConfig,
  fetchAndActivate,
  getAll,
  type RemoteConfig,
} from 'firebase/remote-config';
import { firebaseConfig } from './config';
import { RC_DEFAULTS } from './rcDefaults';

/** reCAPTCHA Enterprise site key registered with App Check for this web app. */
export const RECAPTCHA_ENTERPRISE_SITE_KEY = '6LeFwjkuAAAAAPJBUSDOtn9oQHOGy0cc-U9k7W86';

declare global {
  // eslint-disable-next-line no-var
  var FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean | undefined;
}

/**
 * App Check debug token for local development and judging. Set it with `?judge=<token>` once
 * (it is kept in localStorage) or with VITE_APPCHECK_DEBUG_TOKEN at build time. Tokens are
 * registered in the Firebase console (App Check > Apps > Manage debug tokens).
 */
function debugToken(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const fromUrl = new URLSearchParams(window.location.search).get('judge');
  if (fromUrl) {
    try {
      localStorage.setItem('snagproof.appcheckDebug', fromUrl);
    } catch {
      /* private mode */
    }
    return fromUrl;
  }
  try {
    const stored = localStorage.getItem('snagproof.appcheckDebug');
    if (stored) return stored;
  } catch {
    /* ignore */
  }
  const fromEnv = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN as string | undefined;
  return fromEnv || undefined;
}

let app: FirebaseApp | undefined;
let appCheck: AppCheck | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;
let storage: FirebaseStorage | undefined;
let rc: RemoteConfig | undefined;

export function firebaseApp(): FirebaseApp {
  if (app) return app;
  app = initializeApp(firebaseConfig);
  const token = debugToken();
  if (token) self.FIREBASE_APPCHECK_DEBUG_TOKEN = token;
  appCheck = initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_ENTERPRISE_SITE_KEY),
    isTokenAutoRefreshEnabled: true,
  });
  return app;
}

export function appCheckInstance(): AppCheck {
  firebaseApp();
  return appCheck!;
}

export function usingDebugAppCheck(): boolean {
  return Boolean(debugToken());
}

export function firebaseAuth(): Auth {
  if (!auth) auth = getAuth(firebaseApp());
  return auth;
}

export function firestore(): Firestore {
  if (!db) {
    db = initializeFirestore(firebaseApp(), {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  }
  return db;
}

export function firebaseStorage(): FirebaseStorage {
  if (!storage) storage = getStorage(firebaseApp());
  return storage;
}

export function remoteConfig(): RemoteConfig {
  if (!rc) {
    rc = getRemoteConfig(firebaseApp());
    rc.settings.minimumFetchIntervalMillis = import.meta.env.DEV ? 0 : 3_600_000;
    rc.defaultConfig = RC_DEFAULTS;
  }
  return rc;
}

/** Remote Config values as plain strings; falls back to the bundled defaults offline. */
export async function loadRemoteConfig(): Promise<Record<string, string>> {
  const config = remoteConfig();
  try {
    await fetchAndActivate(config);
  } catch {
    /* offline: last activated values or defaults */
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(getAll(config))) out[k] = v.asString();
  return { ...Object.fromEntries(Object.entries(RC_DEFAULTS).map(([k, v]) => [k, String(v)])), ...out };
}

/**
 * Signs in anonymously when nobody is signed in, and resolves with the user. One shared promise: two screens
 * asking at once must not create two anonymous users (Firestore would then send the second user's token for
 * the first user's writes, and the rules would rightly refuse them).
 */
let signIn: Promise<User> | null = null;
export function ensureSignedIn(): Promise<User> {
  if (!signIn) {
    signIn = (async () => {
      const a = firebaseAuth();
      await a.authStateReady();
      if (a.currentUser) return a.currentUser;
      const cred = await signInAnonymously(a);
      return cred.user;
    })().catch((err) => {
      signIn = null;
      throw err;
    });
  }
  return signIn;
}
