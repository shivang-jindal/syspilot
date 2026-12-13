import { initializeApp } from 'firebase/app';
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut,
  setPersistence, browserLocalPersistence,
  type User,
} from 'firebase/auth';
import { getAnalytics } from 'firebase/analytics';

/** Mandatory-at-runtime Firebase Google sign-in gate. */
export interface AuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

const PREVIEW_USER: AuthUser = {
  uid: 'preview-user',
  email: 'preview@syspilot.local',
  displayName: 'Preview User',
  photoURL: null,
};

/**
 * Dev-only browser preview. Only active in `npm run dev`, in a plain browser
 * (no Tauri bridge), and only with `?previewAuth=1` in the URL. It is compiled
 * out of production builds and never affects the desktop app's mandatory gate.
 */
function isBrowserPreviewAuth(): boolean {
  return import.meta.env.DEV
    && typeof window !== 'undefined'
    && !('__TAURI_INTERNALS__' in window)
    && new URLSearchParams(window.location.search).has('previewAuth');
}

const firebaseConfig = {
  apiKey: 'AIzaSyCOJTYD1aqp2phB0ZqAosJl5und6lGcFoY',
  authDomain: 'nexhigh-linux.firebaseapp.com',
  projectId: 'nexhigh-linux',
  storageBucket: 'nexhigh-linux.firebasestorage.app',
  messagingSenderId: '930521293017',
  appId: '1:930521293017:web:95f556e095df58679c5ec8',
  measurementId: 'G-57RP95FHDS',
};

// Fail early with a clear message instead of showing a broken sign-in screen.
for (const [key, value] of Object.entries(firebaseConfig)) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.startsWith('YOUR_')) {
    throw new Error(`Firebase configuration is incomplete: ${key}`);
  }
}

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();

// Analytics is optional and never blocks sign-in. Some desktop webviews reject
// analytics storage; that must not prevent authentication.
try {
  const maybePromise = getAnalytics(app) as unknown;
  if (maybePromise && typeof (maybePromise as { catch?: unknown }).catch === 'function') {
    void (maybePromise as Promise<unknown>).catch(() => {});
  }
} catch { /* analytics not essential */ }

function mapUser(user: User | null): AuthUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
  };
}

export async function initAuth(onChange: (user: AuthUser | null) => void): Promise<() => void> {
  if (import.meta.env.MODE === 'test') {
    onChange(null);
    return () => {};
  }
  if (isBrowserPreviewAuth()) {
    onChange(PREVIEW_USER);
    return () => {};
  }
  // Keep the session across app restarts.
  await setPersistence(auth, browserLocalPersistence);
  return onAuthStateChanged(auth, (user) => onChange(mapUser(user)));
}

function friendlyAuthError(error: unknown): Error {
  const code = (error as { code?: string } | null)?.code ?? '';
  const raw = error instanceof Error ? error.message : String(error);
  switch (code) {
    case 'auth/popup-blocked':
      return new Error('The Google sign-in window was blocked. Allow pop-ups for SysPilot and try again.');
    case 'auth/popup-closed-by-user':
      return new Error('Sign-in was closed before it finished. Press Continue with Google again.');
    case 'auth/unauthorized-domain':
      return new Error('This app origin is not approved in Firebase. Add localhost and tauri.localhost to Firebase Authorized domains.');
    case 'auth/network-request-failed':
      return new Error('Could not reach Google. Check your internet connection and try again.');
    case 'auth/operation-not-allowed':
      return new Error('Google sign-in is not enabled for this Firebase project. Enable it in Firebase Authentication.');
    case 'auth/account-exists-with-different-credential':
      return new Error('An account already exists with a different sign-in method for this email.');
    default:
      return new Error(raw || 'Google sign-in failed. Please try again.');
  }
}

export async function signInGoogle(): Promise<AuthUser> {
  try {
    const result = await signInWithPopup(auth, provider);
    const user = mapUser(result.user);
    if (!user) throw new Error('Google did not return a valid account.');
    return user;
  } catch (error) {
    throw friendlyAuthError(error);
  }
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

export function currentAuthUser(): AuthUser | null {
  if (isBrowserPreviewAuth()) return PREVIEW_USER;
  return mapUser(auth.currentUser);
}
