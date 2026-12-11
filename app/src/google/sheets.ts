// Access to the topic tracker. Tabs are found by their stable sheet id, so renaming a tab
// doesn't break the mapping. Reading is read-only; the only write is "Mark reviewed", which
// changes the Last Reviewed and # of Reviews cells of one row after Dan confirms a preview.
import { REVIEW_COLS, colLetter, parseUkDate, sameSnapshot, SUBJECT_TABS, type ReviewPlan } from '@euly/shared';
import { getToken, hasToken, SHEETS_READONLY, SHEETS_WRITE } from './auth';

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

async function call<T>(url: string, tokenValue: string, body?: unknown): Promise<T> {
  const r = await fetch(url, body === undefined ? { headers: { Authorization: `Bearer ${tokenValue}` } } : { method: 'POST', headers: { Authorization: `Bearer ${tokenValue}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(explainGoogleError(r.status, await r.json().catch(() => null)));
  return r.json() as Promise<T>;
}

export type TabRead = { subject: string; rows: string[][] } | { subject: string; missing: true };

export async function readTracker(spreadsheetId: string): Promise<TabRead[]> {
  // After Mark reviewed, the write permission (which includes reading) avoids a second sign-in.
  const t = await getToken(hasToken(SHEETS_WRITE) ? SHEETS_WRITE : SHEETS_READONLY);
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

// ---------- Mark reviewed ----------

const sheetsBase = (id: string) => `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}`;
const quoteTab = (t: string) => `'${t.replace(/'/g, "''")}'`;

export type RowRead = { title: string; locale: string; row: string[] };

/** One row, A to H, exactly as stored: formulas as formulas, dates as the Sheet formats them. Asks for write permission. */
export async function readRowForWrite(spreadsheetId: string, sheetGid: number, row: number): Promise<RowRead> {
  const t = await getToken(SHEETS_WRITE);
  const meta = await call<{ properties: { locale: string }; sheets: Array<{ properties: { sheetId: number; title: string } }> }>(`${sheetsBase(spreadsheetId)}?fields=properties.locale,sheets.properties(sheetId,title)`, t);
  const title = meta.sheets.find((s) => s.properties.sheetId === sheetGid)?.properties.title;
  if (!title) throw new Error('That subject’s tab is missing from the Sheet. Refresh and try again.');
  const v = await call<{ values?: string[][] }>(`${sheetsBase(spreadsheetId)}/values/${encodeURIComponent(`${quoteTab(title)}!A${row}:H${row}`)}?valueRenderOption=FORMULA&dateTimeRenderOption=FORMATTED_STRING`, t);
  return { title, locale: meta.properties.locale, row: (v.values?.[0] ?? []).map(String) };
}

export type WriteOutcome = { ok: true; row: string[] } | { ok: false; reason: 'changed' | 'unconfirmed'; row: string[] };

/**
 * Write a confirmed plan. The row is read again first; if anything in A to H differs from the
 * preview, nothing is written and a fresh preview is needed. Afterwards the row is read back and
 * the update only counts as done if the Sheet shows it.
 */
export async function writeReview(spreadsheetId: string, sheetGid: number, plan: Extract<ReviewPlan, { ok: true }>): Promise<WriteOutcome> {
  const before = await readRowForWrite(spreadsheetId, sheetGid, plan.row);
  if (!sameSnapshot(plan.snapshot, before.row)) return { ok: false, reason: 'changed', row: before.row };
  const t = await getToken(SHEETS_WRITE);
  // Dates go in the Sheet's own style so its date format is kept: day/month/year for UK-style
  // locales, otherwise ISO, which every locale reads as a date.
  const dmy = /^(en_GB|en_IE|en_AU|en_NZ|en_IN|fr|de|es|it|pt|nl)/.test(before.locale);
  const value = (c: (typeof plan.changes)[number]) => (c.col === REVIEW_COLS.date && !dmy ? c.write : c.col === REVIEW_COLS.date ? c.after : c.write);
  await call(`${sheetsBase(spreadsheetId)}/values:batchUpdate`, t, {
    valueInputOption: 'USER_ENTERED',
    data: plan.changes.map((c) => ({ range: `${quoteTab(before.title)}!${colLetter(c.col)}${plan.row}`, values: [[value(c)]] }))
  });
  const after = await readRowForWrite(spreadsheetId, sheetGid, plan.row);
  const shows = plan.changes.every((c) => {
    const got = (after.row[c.col] ?? '').trim();
    return c.col === REVIEW_COLS.date ? (parseUkDate(got) ?? got) === c.write : got === c.after;
  });
  return shows ? { ok: true, row: after.row } : { ok: false, reason: 'unconfirmed', row: after.row };
}
