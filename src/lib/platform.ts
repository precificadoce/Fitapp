import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { auth } from './firebase';

const API_BASE_STORAGE_KEY = 'fittrack_api_base_url_v1';

interface NativeGoogleSignInResult {
  credential?: {
    idToken?: string | null;
    accessToken?: string | null;
  } | null;
  user?: {
    uid?: string;
    email?: string | null;
    displayName?: string | null;
  } | null;
}

interface NativeFirebaseAuthPlugin {
  signInWithGoogle: (options?: { skipNativeAuth?: boolean }) => Promise<NativeGoogleSignInResult>;
  signOut: () => Promise<void>;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      FirebaseAuthentication?: NativeFirebaseAuthPlugin;
    };
  };
}

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as CapacitorWindow).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export function getNativeFirebaseAuthPlugin(): NativeFirebaseAuthPlugin | null {
  if (typeof window === 'undefined') return null;
  const plugin = (window as CapacitorWindow).Capacitor?.Plugins?.FirebaseAuthentication;
  if (plugin && typeof plugin.signInWithGoogle === 'function') {
    return plugin;
  }
  return null;
}

export function hasNativeGoogleSignIn(): boolean {
  return isCapacitorNative() && getNativeFirebaseAuthPlugin() !== null;
}

export async function signInWithNativeGoogle(): Promise<void> {
  const plugin = getNativeFirebaseAuthPlugin();
  if (!plugin) {
    const err = new Error('Plugin nativo de login Google não encontrado neste APK.') as Error & { code?: string };
    err.code = 'native/plugin-missing';
    throw err;
  }

  const result = await plugin.signInWithGoogle({ skipNativeAuth: true });
  const idToken = result?.credential?.idToken;
  if (!idToken) {
    const err = new Error('Google não retornou token de autenticação. Verifique SHA-1 e Web Client ID no Firebase.') as Error & {
      code?: string;
    };
    err.code = 'native/missing-id-token';
    throw err;
  }

  const credential = GoogleAuthProvider.credential(idToken);
  await signInWithCredential(auth, credential);
}

export async function signOutNativeGoogle(): Promise<void> {
  const plugin = getNativeFirebaseAuthPlugin();
  if (!plugin) return;
  try {
    await plugin.signOut();
  } catch {
    // Ignore native sign-out errors if user was not natively signed in
  }
}

export function normalizeApiBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('URL inválida. Use o formato https://seu-servidor.com');
  }
  const isLocalHost =
    parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalHost)) {
    throw new Error('Por segurança, o servidor de IA deve usar HTTPS.');
  }
  return parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, ''));
}

export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(API_BASE_STORAGE_KEY);
      if (saved && saved.trim()) {
        return normalizeApiBaseUrl(saved);
      }
    } catch {
      // Ignore invalid saved URL or storage errors
    }
  }
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  if (typeof envUrl === 'string' && envUrl.trim()) {
    try {
      return normalizeApiBaseUrl(envUrl);
    } catch {
      return '';
    }
  }
  return '';
}

export function setApiBaseUrl(raw: string): string {
  const normalized = normalizeApiBaseUrl(raw);
  if (typeof window !== 'undefined') {
    if (normalized) {
      window.localStorage.setItem(API_BASE_STORAGE_KEY, normalized);
    } else {
      window.localStorage.removeItem(API_BASE_STORAGE_KEY);
    }
  }
  return normalized;
}
