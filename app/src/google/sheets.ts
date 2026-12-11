// Read-only access to the topic tracker. Tabs are found by their stable sheet id, so
// renaming a tab doesn't break the mapping. Nothing is ever written to the Sheet here.
import { SUBJECT_TABS } from '@euly/shared';
import { getToken, SHEETS_READONLY } from './auth';

export const spreadsheetIdFrom = (input: string): string | null => {
  const m = /\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/.exec(input) ?? /^([a-zA-Z0-9_-]{30,})$/.exec(input.trim());
  return m ? m[1]! : null;
};

async function call<T>(url: string, tokenValue: string): Promise<T> {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${tokenValue}` } });
  if (r.status === 401 || r.status === 403) throw new Error('Google refused access to this Sheet. Sign in again with the account that owns it.');
  if (r.status === 404) throw new Error('Sheet not found. Check the link in Settings.');
  if (!r.ok) throw new Error(`Google Sheets error ${r.status}.`);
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
