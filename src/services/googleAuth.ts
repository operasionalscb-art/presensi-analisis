import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  'https://www.googleapis.com/auth/drive.file',
];

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({
  prompt: 'select_account',
});

let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function formatAuthErrorMessage(error: unknown): string {
  const err = error as { code?: string; message?: string } | null;
  const code = err?.code || '';
  const msg = (err?.message || '').toLowerCase();

  if (code === 'auth/popup-blocked') {
    return 'Pop-up masuk Google diblokir oleh browser. Izinkan pop-up untuk situs ini di bilah alamat browser, atau buka aplikasi di tab baru lalu coba lagi.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Jendela masuk Google ditutup sebelum proses selesai. Jika akun Google lain ditolak (403 access_denied / aplikasi masih mode pengujian), tambahkan email akun tersebut ke daftar Test Users di Google Cloud Console atau ubah status ke Production.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Permintaan masuk sebelumnya dibatalkan karena ada pop-up lain yang aktif. Klik tombol "Sign in with Google" sekali saja dan selesaikan di jendela pop-up.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host =
      typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
    return `Domain "${host}" belum terdaftar di Authorized Domains pada Firebase Authentication. Tambahkan domain tersebut di pengaturan Firebase agar akun Google dapat masuk.`;
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi jaringan ke layanan masuk Google terputus. Periksa koneksi internet Anda lalu coba masuk kembali.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Metode login dengan Google belum diaktifkan pada proyek Firebase aplikasi ini.';
  }
  if (code === 'auth/user-disabled') {
    return 'Akun Google ini telah dinonaktifkan pada proyek aplikasi.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'Email ini sudah terhubung dengan metode masuk berbeda. Gunakan metode masuk sebelumnya.';
  }
  if (
    msg.includes('access_denied') ||
    msg.includes('403') ||
    msg.includes('org_internal')
  ) {
    return 'Akses akun Google ini ditolak oleh pengaturan izin aplikasi. Untuk akun Google lain, pastikan email sudah ditambahkan sebagai Test User pada Google Cloud Console (OAuth consent screen) atau status aplikasi sudah dipublikasikan.';
  }
  if (code) {
    return `Gagal masuk dengan Google (${code}). Izinkan pop-up browser dan pastikan akun Google memiliki izin akses aplikasi.`;
  }
  return err?.message || 'Proses masuk gagal. Izinkan pop-up browser dan coba lagi.';
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  if (isSigningIn) {
    return null;
  }
  try {
    isSigningIn = true;
    // Ensure Google always shows the account selector when switching accounts
    provider.setCustomParameters({
      prompt: 'select_account',
    });
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal mendapatkan token akses Google Drive.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const clearCachedToken = () => {
  cachedAccessToken = null;
};

export const logout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
};
