// Read-only access to the topic tracker. Tabs are found by their stable sheet id, so
// renaming a tab doesn't break the mapping. Nothing is ever written to the Sheet here.
import { SUBJECT_TABS } from '@euly/shared';
import { getToken, SHEETS_READONLY } from './auth';

export const spreadsheetIdFrom = (input: string): string | null => {
  const m = /\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/.exec(input) ?? /^([a-zA-Z0-9_-]{30,})$/.exec(input.trim());
  return m ? m[1]! : null;
};

/** Turns a Google API error into a message that says what to do. Google's own text is kept. */
export function explainGoogleError(status: number, body: { error?: { message?: string; status?: string; details?: Array<{ reason?: string; metadata?: Record<string, string> }> } } | null, api: 'sheets' | 'calendar' = 'sheets'): string {
  const e = body?.error;
  const reasons = (e?.details ?? []).map((d) => d.reason ?? '');
  const google = e?.message ? ` Google said: "${e.message}"` : '';
  if (reasons.includes('SERVICE_DISABLED') || reasons.includes('accessNotConfigured') || /has not been used|is disabled/i.test(e?.message ?? '')) {
    const project = e?.details?.find((d) => d.metadata?.consumer)?.metadata?.consumer?.replace('projects/', '');
    const [name, host] = api === 'calendar' ? ['Google Calendar API', 'calendar-json.googleapis.com'] : ['Google Sheets API', 'sheets.googleapis.com'];
    return `The ${name} is turned off in your Google Cloud project. Open console.cloud.google.com/apis/library/${host}${project ? `?project=${project}` : ''}, click Enable, wait a minute, then try again.`;
  }
  if (api === 'calendar') {
    if (status === 401) return `Google sign-in expired. Press Refresh again.${google}`;
    if (status === 403) return `Google refused access. Choose the Google account with your calendar and tick the Calendar permission.${google}`;
    return `Google Calendar error ${status}.${google}`;
  }
  if (status === 401) return `Google sign-in expired. Press Read my Sheet again.${google}`;
  if (status === 403) return `Google refused access. Make sure you chose the Google account that owns the Sheet, and ticked the Sheets permission.${google}`;
  if (status === 404) return `Sheet not found. Check the link (Settings → Google → Unlink tracker, then paste it again).${google}`;
  return `Google Sheets error ${status}.${google}`;
}

async function call<T>(url: string, tokenValue: string): Promise<T> {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${tokenValue}` } });
  if (!r.ok) throw new Error(explainGoogleError(r.status, await r.json().catch(() => null)));
  return r.json() as Promise<T>;
}

export type TabRead = { subject: string; rows: string[][] } | { subject: string; missing: true };

export async function readTracker(spreadsheetId: string): Promise<TabRead[]> {
  const t = await getToken(SHEETS_READONLY);
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`;
  const meta = await call<{ sheets: Array<{ properties: { sheetId: number; title: string } }> }>(`${base}?fields=sheets.properties(sheetId,title)`, t);
  const titleOf = new Map(meta.sheets.map((s) => [s.properties.sheetId, s.properties.title]));
  const found = SUBJECT_TABS.filter((s) => titleOf.has(s.sheetId));
  const out: TabRead[] = SUBJECT_TABS.filter((s) => !titleOf.has(s.sheetId)).map((s) => ({ subject: s.key, missing: true as const }));
  if (!found.length) return out;
  const q = found.map((s) => `ranges=${encodeURIComponent(`'${titleOf.get(s.sheetId)!.replace(/'/g, "''")}'!A1:H500`)}`).join('&');
  const vals = await call<{ valueRanges: Array<{ values?: string[][] }> }>(`${base}/values:batchGet?${q}&valueRenderOption=FORMATTED_VALUE&majorDimension=ROWS`, t);
  found.forEach((s, i) => out.push({ subject: s.key, rows: vals.valueRanges[i]?.values ?? [] }));
  return out;
}
