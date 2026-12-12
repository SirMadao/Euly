// Google sign-in with Google Identity Services (token model). The access token lives in
// memory only: it is never written to the database, localStorage or backups, and it
// expires after about an hour. No client secret exists in a browser app.
export const GOOGLE_CLIENT_ID = '1069925343282-lilk20pd49s146tkr076qsg7is6ve2so.apps.googleusercontent.com';
export const SHEETS_READONLY = 'https://www.googleapis.com/auth/spreadsheets.readonly';
/** Read-only Calendar: the list of calendars and their events. Reading never changes anything. */
export const CALENDAR_READONLY = 'https://www.googleapis.com/auth/calendar.readonly';
/**
 * Sheets read and write. Asked for only when Dan confirms "Mark reviewed"; Euly then writes two
 * cells of that one row (Last Reviewed, # of Reviews) and nothing else.
 */
export const SHEETS_WRITE = 'https://www.googleapis.com/auth/spreadsheets';
/**
 * Calendar events, read and write. Asked for only from Chronos's confirmed "Add to Google Calendar"
 * (or update/remove of an event Euly published); never for reading commitments.
 */
export const CALENDAR_EVENTS = 'https://www.googleapis.com/auth/calendar.events';
const SCOPE_NAME: Record<string, string> = { [SHEETS_READONLY]: 'read your Sheets', [CALENDAR_READONLY]: 'read your Calendar', [SHEETS_WRITE]: 'update your Sheets', [CALENDAR_EVENTS]: 'add events to your Calendar' };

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

// One token per scope, so connecting Calendar doesn't sign Academy's Sheet read out (or the reverse).
const tokens = new Map<string, { value: string; expiresAt: number }>();

/** Any live Google sign-in in this window. */
export const signedIn = () => [...tokens.values()].some((t) => t.expiresAt > Date.now());
export const hasToken = (scope: string) => { const t = tokens.get(scope); return !!t && t.expiresAt > Date.now() + 60_000; };

/** Returns a valid access token for `scope`, opening Google's consent popup if needed. Call from a click. */
export async function getToken(scope: string): Promise<string> {
  if (hasToken(scope)) return tokens.get(scope)!.value;
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error_description ?? r.error ?? 'Google sign-in failed.'));
        const scopes = new Set((r.scope ?? '').split(' '));
        if (!scopes.has(scope)) return reject(new Error(`Permission to ${SCOPE_NAME[scope] ?? 'use Google'} was not granted.`));
        tokens.set(scope, { value: r.access_token, expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000 });
        resolve(r.access_token);
      },
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Sign-in window was closed.' : e.message ?? 'Google sign-in failed.'))
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export function signOut() {
  if (window.google) for (const t of tokens.values()) window.google.accounts.oauth2.revoke(t.value);
  tokens.clear();
}
