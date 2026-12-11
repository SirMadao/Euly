// Google sign-in with Google Identity Services (token model). The access token lives in
// memory only: it is never written to the database, localStorage or backups, and it
// expires after about an hour. No client secret exists in a browser app.
export const GOOGLE_CLIENT_ID = '1069925343282-lilk20pd49s146tkr076qsg7is6ve2so.apps.googleusercontent.com';
export const SHEETS_READONLY = 'https://www.googleapis.com/auth/spreadsheets.readonly';

type TokenResponse = { access_token?: string; expires_in?: number; scope?: string; error?: string; error_description?: string };
type TokenClient = { requestAccessToken: (o?: { prompt?: string }) => void };
declare global {
  interface Window {
    google?: { accounts: { oauth2: { initTokenClient: (c: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string; message?: string }) => void }) => TokenClient; revoke: (t: string, cb?: () => void) => void } } };
  }
}

let script: Promise<void> | null = null;
function loadGis(): Promise<void> {
  script ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { script = null; reject(new Error('Could not reach Google. Check your connection.')); };
    document.head.appendChild(s);
  });
  return script;
}

let token: { value: string; expiresAt: number; scopes: Set<string> } | null = null;

export const hasToken = (scope: string) => !!token && token.expiresAt > Date.now() + 60_000 && token.scopes.has(scope);

/** Returns a valid access token for `scope`, opening Google's consent popup if needed. Call from a click. */
export async function getToken(scope: string): Promise<string> {
  if (hasToken(scope)) return token!.value;
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error_description ?? r.error ?? 'Google sign-in failed.'));
        const scopes = new Set((r.scope ?? '').split(' '));
        if (!scopes.has(scope)) return reject(new Error('Permission to read your Sheets was not granted.'));
        token = { value: r.access_token, expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000, scopes };
        resolve(r.access_token);
      },
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Sign-in window was closed.' : e.message ?? 'Google sign-in failed.'))
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export function signOut() {
  if (token && window.google) window.google.accounts.oauth2.revoke(token.value);
  token = null;
}
