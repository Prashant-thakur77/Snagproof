// "Save to my project": signs in anonymously and keeps the list on the person's user document.
// Loaded on demand so the panel opens fast. If sign-in isn't enabled on the project, the caller
// shows a plain message and Copy keeps working.
import { firebaseApp } from './firebase';

export interface SavedItem {
  title: string;
  room: string | null;
  trade: string | null;
  severity: string | null;
  quote: string;
}

export class SignInUnavailable extends Error {}

export async function saveItems(items: SavedItem[], meta: { source: string; pageUrl?: string }): Promise<void> {
  const app = firebaseApp();
  if (!app) throw new Error('Firebase is not started');
  const [{ getAuth, signInAnonymously }, { getFirestore, doc, setDoc, arrayUnion }] = await Promise.all([
    import('firebase/auth/web-extension'),
    import('firebase/firestore'),
  ]);
  const auth = getAuth(app);
  let uid = auth.currentUser?.uid;
  if (!uid) {
    try {
      uid = (await signInAnonymously(auth)).user.uid;
    } catch (err) {
      throw new SignInUnavailable(err instanceof Error ? err.message : String(err));
    }
  }
  await setDoc(
    doc(getFirestore(app), 'users', uid),
    {
      extension_drafts: arrayUnion({
        items,
        source: meta.source,
        page_url: meta.pageUrl ?? null,
        saved_at: new Date().toISOString(),
      }),
    },
    { merge: true },
  );
}
